
import os
import re
import json
import time
from pathlib import Path
from functools import lru_cache
from typing import Literal
from urllib.parse import urlparse

import numpy as np
import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from rank_bm25 import BM25Okapi

BASE = Path(__file__).resolve().parent
INDEX = BASE / "index"

# Load saved artifacts
with open(INDEX / "corpus_records.json", encoding="utf-8") as f:
    CORPUS = json.load(f)

with open(INDEX / "semantic_chunks.json", encoding="utf-8") as f:
    CHUNKS = json.load(f)

EMBEDDINGS = np.load(
    INDEX / "semantic_embeddings.npy",
    mmap_mode="r"
)

with open(BASE / "stair_v4_config.json", encoding="utf-8") as f:
    CONFIG = json.load(f)

assert len(CORPUS) == 777
assert len(CHUNKS) == len(EMBEDDINGS)

SECTION_COUNT = len(CORPUS)
SECTION_BY_ID = {record["section_id"]: record for record in CORPUS}
RESULTS_DIR = BASE / "results"

TOKEN_RE = re.compile(r"[a-z0-9]+|[×]")

def tokenize(text):
    return TOKEN_RE.findall(str(text).lower())

def make_search_text(record):
    return " ".join([
        record.get("title", ""),
        record.get("parent_title") or "",
        record.get("chapter_title") or "",
        " ".join(record.get("hierarchy_path", [])),
        record.get("text", "")
    ])

# Build BM25 index
BM25 = BM25Okapi([
    tokenize(make_search_text(record))
    for record in CORPUS
])

CHUNK_SECTION_INDICES = np.array(
    [c["section_index"] for c in CHUNKS],
    dtype=np.int32
)

if np.any(CHUNK_SECTION_INDICES >= SECTION_COUNT):
    raise ValueError("Invalid section index in chunk mapping.")

PDF_URL = (
    "https://s3-us-west-2.amazonaws.com/"
    "classic.d2l.ai/d2l-en.pdf"
)

BM25_WEIGHT = float(CONFIG.get("bm25_weight", 0.90))
SEMANTIC_WEIGHT = float(CONFIG.get("semantic_weight", 0.10))
RRF_CONSTANT = 60

# Load semantic model only when Hybrid search is requested
@lru_cache(maxsize=1)
def get_embedding_model():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(
        CONFIG["embedding_model"],
        device="cpu"
    )

app = FastAPI(
    title="STAIR V4 API",
    description="Structure-Aware Intelligent Retrieval",
    version="4.0.0"
)

DEFAULT_CORS_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
]


def _get_cors_origins() -> list[str]:
    extra = os.environ.get("CORS_ORIGINS", "")
    frontend_url = os.environ.get("FRONTEND_URL", "")
    raw_items = [item.strip().rstrip("/") for item in f"{extra},{frontend_url}".split(",")]
    origins = list(DEFAULT_CORS_ORIGINS)
    for origin in raw_items:
        if origin and origin not in origins:
            origins.append(origin)
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_origin_regex=r"^https://[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

class SearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=1000)
    mode: Literal["BM25", "Hybrid"] = "BM25"
    top_k: int = Field(default=5, ge=1, le=10)


class DenseRetrieveRequest(BaseModel):
    query: str = Field(min_length=2, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=10)


class RagGenerateRequest(BaseModel):
    query: str = Field(min_length=2, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=10)
    retriever: Literal["dense_semantic", "stair_hybrid"] = "dense_semantic"

@app.get("/")
def root():
    return {
        "project": "STAIR V4",
        "status": "running",
        "description": "Structure-Aware Intelligent Retrieval"
    }

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "sections": len(CORPUS),
        "semantic_chunks": len(CHUNKS),
        "embedding_dimensions": int(EMBEDDINGS.shape[1]),
        "embedding_model": CONFIG["embedding_model"]
    }

@app.get("/api/config")
def get_config():
    return {
        "project": "STAIR V4",
        "version": "4.0.0",
        "sections": len(CORPUS),
        "retrieval_modes": ["BM25", "Hybrid"],
        "default_mode": "BM25",
        "embedding_model": CONFIG["embedding_model"]
    }


def _to_float(value):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    return None


def _load_evaluation_method(method_id: str, label: str, filename: str):
    path = RESULTS_DIR / filename
    if not path.is_file():
        return {
            "id": method_id,
            "label": label,
            "source_file": filename,
            "available": False,
            "error": f"Evaluation file '{filename}' not found.",
            "num_questions": None,
            "weights": None,
            "metrics": {
                "recall_at_1": None,
                "recall_at_3": None,
                "recall_at_5": None,
                "recall_at_10": None,
                "mrr": None,
            },
        }

    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        return {
            "id": method_id,
            "label": label,
            "source_file": filename,
            "available": False,
            "error": f"Failed to parse '{filename}': {type(exc).__name__}: {exc}",
            "num_questions": None,
            "weights": None,
            "metrics": {
                "recall_at_1": None,
                "recall_at_3": None,
                "recall_at_5": None,
                "recall_at_10": None,
                "mrr": None,
            },
        }

    if not isinstance(data, dict):
        return {
            "id": method_id,
            "label": label,
            "source_file": filename,
            "available": False,
            "error": f"Unexpected JSON root type in '{filename}'.",
            "num_questions": None,
            "weights": None,
            "metrics": {
                "recall_at_1": None,
                "recall_at_3": None,
                "recall_at_5": None,
                "recall_at_10": None,
                "mrr": None,
            },
        }

    metrics_obj = data.get("metrics") if isinstance(data.get("metrics"), dict) else {}
    recall_obj = data.get("recall") if isinstance(data.get("recall"), dict) else {}

    recall_1 = _to_float(metrics_obj.get("recall@1", recall_obj.get("1")))
    recall_3 = _to_float(metrics_obj.get("recall@3", recall_obj.get("3")))
    recall_5 = _to_float(metrics_obj.get("recall@5", recall_obj.get("5")))
    recall_10 = _to_float(metrics_obj.get("recall@10", recall_obj.get("10")))
    mrr = _to_float(metrics_obj.get("mrr", data.get("mrr")))

    results_list = data.get("results")
    num_questions = len(results_list) if isinstance(results_list, list) else None

    bm25_w = _to_float(data.get("bm25_weight"))
    sem_w = _to_float(data.get("semantic_weight"))
    weights = (
        {"bm25_weight": bm25_w, "semantic_weight": sem_w}
        if bm25_w is not None and sem_w is not None
        else None
    )

    return {
        "id": method_id,
        "label": label,
        "source_file": filename,
        "available": True,
        "error": None,
        "num_questions": num_questions,
        "weights": weights,
        "metrics": {
            "recall_at_1": recall_1,
            "recall_at_3": recall_3,
            "recall_at_5": recall_5,
            "recall_at_10": recall_10,
            "mrr": mrr,
        },
    }


@app.get("/api/sections/{section_id}")
def get_section(section_id: str):
    record = SECTION_BY_ID.get(section_id)
    if record is None:
        raise HTTPException(
            status_code=404,
            detail=f"Section '{section_id}' not found."
        )

    page = record["page"]
    return {
        "section_id": record["section_id"],
        "title": record["title"],
        "chapter_title": record.get("chapter_title"),
        "parent_title": record.get("parent_title"),
        "hierarchy_path": record.get("hierarchy_path", []),
        "page": page,
        "end_page": record["end_page"],
        "pdf_url": f"{PDF_URL}#page={page}",
        "text": record.get("text", ""),
    }


@app.get("/api/evaluation")
def get_evaluation():
    methods = [
        _load_evaluation_method("bm25", "BM25 Baseline", "bm25_baseline.json"),
        _load_evaluation_method("semantic", "Semantic (all-MiniLM-L6-v2)", "semantic_evaluation.json"),
        _load_evaluation_method("hybrid", "Hybrid (BM25 + Semantic RRF)", "stair_v4_final_test.json"),
    ]

    return {
        "dataset": {
            "sections": SECTION_COUNT,
            "semantic_chunks": len(CHUNKS),
            "test_questions": CONFIG.get("test_questions"),
            "validation_questions": CONFIG.get("validation_questions"),
        },
        "config": {
            "embedding_model": CONFIG.get("embedding_model"),
            "embedding_dimensions": CONFIG.get("embedding_dimensions"),
            "bm25_weight": BM25_WEIGHT,
            "semantic_weight": SEMANTIC_WEIGHT,
            "rrf_constant": RRF_CONSTANT,
            "recommended_default": CONFIG.get("recommended_default", "BM25"),
        },
        "methods": methods,
    }

@app.post("/api/search")
def search(request: SearchRequest):

    query = request.query.strip()

    if not query:
        raise HTTPException(400, "Search query cannot be empty.")

    try:
        # BM25 ranking
        bm25_scores = BM25.get_scores(tokenize(query))

        bm25_order = np.argsort(
            -bm25_scores,
            kind="stable"
        )

        bm25_ranks = np.empty(SECTION_COUNT, dtype=np.int32)
        bm25_ranks[bm25_order] = np.arange(
            1, SECTION_COUNT + 1
        )

        semantic_ranks = None
        semantic_chunk_scores = None

        if request.mode == "Hybrid":

            model = get_embedding_model()

            query_embedding = model.encode(
                [query],
                convert_to_numpy=True,
                normalize_embeddings=True
            )[0].astype(np.float32)

            semantic_chunk_scores = (
                EMBEDDINGS @ query_embedding
            )

            section_scores = np.full(
                SECTION_COUNT,
                -np.inf,
                dtype=np.float32
            )

            np.maximum.at(
                section_scores,
                CHUNK_SECTION_INDICES,
                semantic_chunk_scores
            )

            semantic_order = np.argsort(
                -section_scores,
                kind="stable"
            )

            semantic_ranks = np.empty(
                SECTION_COUNT,
                dtype=np.int32
            )

            semantic_ranks[semantic_order] = np.arange(
                1, SECTION_COUNT + 1
            )

            final_scores = (
                BM25_WEIGHT / (RRF_CONSTANT + bm25_ranks)
                +
                SEMANTIC_WEIGHT / (RRF_CONSTANT + semantic_ranks)
            )

            ranked_indices = np.argsort(
                -final_scores,
                kind="stable"
            )[:request.top_k]

        else:
            ranked_indices = bm25_order[:request.top_k]

        results = []
        query_terms = set(tokenize(query))

        for rank, idx in enumerate(ranked_indices, 1):

            record = CORPUS[int(idx)]

            matching_chunks = np.where(
                CHUNK_SECTION_INDICES == idx
            )[0]

            if request.mode == "Hybrid":

                best_chunk = matching_chunks[
                    np.argmax(
                        semantic_chunk_scores[matching_chunks]
                    )
                ]

                semantic_rank = int(semantic_ranks[idx])

            else:

                overlaps = []

                for chunk_idx in matching_chunks:
                    chunk_tokens = set(
                        tokenize(CHUNKS[chunk_idx]["text"])
                    )

                    overlaps.append(
                        len(query_terms.intersection(chunk_tokens))
                    )

                best_chunk = matching_chunks[int(np.argmax(overlaps))]
                semantic_rank = None

            passage = CHUNKS[int(best_chunk)]["text"]

            if "Content:" in passage:
                passage = passage.split("Content:", 1)[1].strip()

            page = record["page"]
            end_page = record["end_page"]

            results.append({
                "rank": rank,
                "section_id": record["section_id"],
                "title": record["title"],
                "parent_title": record.get("parent_title"),
                "chapter": record.get("chapter_title"),
                "hierarchy": record.get("hierarchy_path", []),
                "page": page,
                "end_page": end_page,
                "pdf_url": f"{PDF_URL}#page={page}",
                "bm25_rank": int(bm25_ranks[idx]),
                "semantic_rank": semantic_rank,
                "matched_passage": passage[:1200]
            })

        return {
            "query": query,
            "mode": request.mode,
            "total_results": len(results),
            "results": results
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"{type(exc).__name__}: {exc}"
        ) from exc


def _retrieve_dense_chunks(query: str, top_k: int):
    """Phase 1: Dense Semantic / RAG chunk retriever over existing 2,303 embeddings."""
    model = get_embedding_model()

    query_embedding = model.encode(
        [query],
        convert_to_numpy=True,
        normalize_embeddings=True
    )[0].astype(np.float32)

    chunk_scores = EMBEDDINGS @ query_embedding
    top_indices = np.argsort(-chunk_scores, kind="stable")[:top_k]

    results = []
    for rank, chunk_idx in enumerate(top_indices, 1):
        idx_int = int(chunk_idx)
        chunk = CHUNKS[idx_int]
        section_idx = int(CHUNK_SECTION_INDICES[idx_int])
        record = CORPUS[section_idx]

        passage = chunk["text"]
        if "Content:" in passage:
            passage = passage.split("Content:", 1)[1].strip()

        page = record["page"]
        end_page = record["end_page"]

        results.append({
            "rank": rank,
            "chunk_index": idx_int,
            "chunk_number": chunk.get("chunk_number"),
            "section_id": record["section_id"],
            "title": record["title"],
            "parent_title": record.get("parent_title"),
            "chapter": record.get("chapter_title"),
            "hierarchy": record.get("hierarchy_path", []),
            "page": page,
            "end_page": end_page,
            "pdf_url": f"{PDF_URL}#page={page}",
            "similarity_score": round(float(chunk_scores[idx_int]), 4),
            "chunk_text": passage[:1200],
        })

    return results


@app.post("/api/rag/retrieve")
def rag_retrieve(request: DenseRetrieveRequest):
    query = request.query.strip()
    if len(query) < 2:
        raise HTTPException(400, "Search query must be at least 2 characters.")

    started = time.perf_counter()
    try:
        results = _retrieve_dense_chunks(query, request.top_k)
        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "query": query,
            "method": "Dense Semantic / RAG Retriever",
            "embedding_model": CONFIG["embedding_model"],
            "total_chunks_searched": len(CHUNKS),
            "total_results": len(results),
            "latency_ms": latency_ms,
            "results": results,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"{type(exc).__name__}: {exc}"
        ) from exc


def _resolve_llm_config():
    """Resolve OpenAI-compatible LLM settings purely from environment variables."""
    key_candidates = [
        ("LLM_API_KEY", "OpenAI-Compatible", None, None),
        ("OPENAI_API_KEY", "OpenAI", "https://api.openai.com/v1", "gpt-4o-mini"),
        ("GROQ_API_KEY", "Groq", "https://api.groq.com/openai/v1", "llama-3.1-8b-instant"),
        ("OPENROUTER_API_KEY", "OpenRouter", "https://openrouter.ai/api/v1", "openai/gpt-4o-mini"),
        ("TOGETHER_API_KEY", "Together AI", "https://api.together.xyz/v1", "meta-llama/Llama-3.3-70B-Instruct-Turbo"),
    ]

    api_key = None
    inferred_provider = None
    inferred_base_url = None
    inferred_model = None

    for env_name, provider_name, default_url, default_model in key_candidates:
        val = os.environ.get(env_name, "").strip()
        if val:
            api_key = val
            inferred_provider = provider_name
            inferred_base_url = default_url
            inferred_model = default_model
            break

    explicit_base_url = (
        os.environ.get("LLM_BASE_URL", "").strip()
        or os.environ.get("OPENAI_BASE_URL", "").strip()
    )
    base_url = explicit_base_url or inferred_base_url or "https://api.openai.com/v1"

    explicit_model = (
        os.environ.get("LLM_MODEL", "").strip()
        or os.environ.get("OPENAI_MODEL", "").strip()
    )
    model = explicit_model or inferred_model or "gpt-4o-mini"

    # Allow local OpenAI-compatible endpoints (e.g. Ollama / LM Studio) when LLM_BASE_URL is explicitly configured
    configured = bool(api_key or explicit_base_url)
    provider = (
        inferred_provider
        if inferred_provider
        else ("Local OpenAI-Compatible" if explicit_base_url else None)
    )

    parsed_host = urlparse(base_url).netloc if configured else None

    return {
        "configured": configured,
        "provider": provider,
        "model": model if configured else None,
        "base_url": base_url.rstrip("/") if configured else None,
        "base_url_host": parsed_host,
        "api_key": api_key or ("local-no-key" if explicit_base_url else None),
    }


def _build_answer_evaluation_framework():
    """Return RAG answer evaluation framework metadata without fabricating scores."""
    eval_path = RESULTS_DIR / "rag_answer_evaluation.json"
    saved_scores = None
    evaluated = False

    if eval_path.is_file():
        try:
            with open(eval_path, encoding="utf-8") as f:
                payload = json.load(f)
            if isinstance(payload, dict) and isinstance(payload.get("metrics"), dict):
                saved_scores = payload["metrics"]
                evaluated = True
        except Exception:
            saved_scores = None
            evaluated = False

    dimensions = [
        {
            "id": "answer_correctness",
            "label": "Answer Correctness",
            "description": "Agreement of generated claims with reference textbook explanations on the 111-question benchmark.",
            "status": "Evaluated" if evaluated else "Not yet evaluated",
            "score": _to_float(saved_scores.get("answer_correctness")) if saved_scores else None,
            "unit": "ratio",
        },
        {
            "id": "faithfulness",
            "label": "Faithfulness (Groundedness)",
            "description": "Fraction of generated statements directly supported by the retrieved context passages without hallucination.",
            "status": "Evaluated" if evaluated else "Not yet evaluated",
            "score": _to_float(saved_scores.get("faithfulness")) if saved_scores else None,
            "unit": "ratio",
        },
        {
            "id": "citation_accuracy",
            "label": "Citation Accuracy",
            "description": "Whether inline [n] citations accurately point to the section and page containing the cited evidence.",
            "status": "Evaluated" if evaluated else "Not yet evaluated",
            "score": _to_float(saved_scores.get("citation_accuracy")) if saved_scores else None,
            "unit": "ratio",
        },
        {
            "id": "response_latency",
            "label": "Response Latency",
            "description": "End-to-end generation time (retrieval + LLM completion) measured in milliseconds across benchmark queries.",
            "status": "Evaluated" if evaluated else "Not yet evaluated",
            "score": _to_float(saved_scores.get("response_latency_ms")) if saved_scores else None,
            "unit": "ms",
        },
    ]

    return {
        "evaluated": evaluated,
        "dataset_questions": CONFIG.get("test_questions", 111),
        "note": (
            "Actual RAG answer-generation metrics loaded from results/rag_answer_evaluation.json."
            if evaluated
            else "No batch LLM answer evaluation has been run yet. Retrieval metrics (Recall@K, MRR) are reported separately from answer-generation metrics."
        ),
        "dimensions": dimensions,
    }


@app.get("/api/rag/status")
def rag_status():
    cfg = _resolve_llm_config()
    return {
        "configured": cfg["configured"],
        "provider": cfg["provider"],
        "model": cfg["model"],
        "base_url_host": cfg["base_url_host"],
        "supported_env_vars": [
            "LLM_API_KEY / OPENAI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY / TOGETHER_API_KEY",
            "LLM_BASE_URL / OPENAI_BASE_URL",
            "LLM_MODEL / OPENAI_MODEL",
        ],
        "answer_evaluation_framework": _build_answer_evaluation_framework(),
    }


@app.post("/api/rag/generate")
def rag_generate(request: RagGenerateRequest):
    query = request.query.strip()
    if len(query) < 2:
        raise HTTPException(400, "Search query must be at least 2 characters.")

    try:
        if request.retriever == "stair_hybrid":
            search_res = search(
                SearchRequest(query=query, mode="Hybrid", top_k=request.top_k)
            )
            citations = [
                {
                    "index": idx,
                    "section_id": item["section_id"],
                    "title": item["title"],
                    "chapter": item.get("chapter"),
                    "page": item["page"],
                    "end_page": item["end_page"],
                    "pdf_url": item["pdf_url"],
                    "passage": item["matched_passage"],
                }
                for idx, item in enumerate(search_res["results"], 1)
            ]
        else:
            dense_results = _retrieve_dense_chunks(query, request.top_k)
            citations = [
                {
                    "index": idx,
                    "section_id": item["section_id"],
                    "title": item["title"],
                    "chapter": item.get("chapter"),
                    "page": item["page"],
                    "end_page": item["end_page"],
                    "pdf_url": item["pdf_url"],
                    "passage": item["chunk_text"],
                }
                for idx, item in enumerate(dense_results, 1)
            ]

        cfg = _resolve_llm_config()
        if not cfg["configured"]:
            return {
                "query": query,
                "retriever": request.retriever,
                "configured": False,
                "generated": False,
                "provider": None,
                "model": None,
                "reason": (
                    "RAG answer generation is disabled because no OpenAI-compatible LLM provider "
                    "is configured on the backend (set OPENAI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, "
                    "or LLM_API_KEY + LLM_BASE_URL). Retrieval comparison remains fully operational."
                ),
                "latency_ms": None,
                "answer": None,
                "citations": citations,
            }

        context_blocks = [
            f"[{c['index']}] Section: {c['title']} ({c['section_id']}, Chapter: {c['chapter'] or 'N/A'}, PDF p. {c['page']})\n{c['passage']}"
            for c in citations
        ]

        messages = [
            {
                "role": "system",
                "content": (
                    "You are an academic deep-learning textbook assistant. Answer the user's question "
                    "strictly using ONLY the numbered retrieved textbook passages provided below. "
                    "Cite supporting passages inline using numbered brackets like [1] or [2]. "
                    "Do not invent facts or equations absent from the passages; if evidence is incomplete, state what is missing."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Question: {query}\n\n"
                    f"Retrieved Textbook Evidence:\n\n" + "\n\n---\n\n".join(context_blocks)
                ),
            },
        ]

        started = time.perf_counter()
        try:
            llm_response = requests.post(
                f"{cfg['base_url']}/chat/completions",
                headers={
                    "Authorization": f"Bearer {cfg['api_key']}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": cfg["model"],
                    "messages": messages,
                    "temperature": 0.1,
                    "max_tokens": 700,
                },
                timeout=60,
            )
        except requests.RequestException as exc:
            raise HTTPException(
                status_code=502,
                detail=f"LLM provider request failed ({cfg['provider']}): {type(exc).__name__}: {exc}",
            ) from exc

        if not llm_response.ok:
            raise HTTPException(
                status_code=502,
                detail=f"LLM provider returned HTTP {llm_response.status_code}: {llm_response.text[:300]}",
            )

        payload = llm_response.json()
        choices = payload.get("choices") or []
        answer_text = (
            choices[0].get("message", {}).get("content", "").strip()
            if choices
            else ""
        )
        if not answer_text:
            raise HTTPException(
                status_code=502,
                detail="LLM provider returned an empty completion.",
            )

        latency_ms = round((time.perf_counter() - started) * 1000)

        return {
            "query": query,
            "retriever": request.retriever,
            "configured": True,
            "generated": True,
            "provider": cfg["provider"],
            "model": payload.get("model") or cfg["model"],
            "reason": None,
            "latency_ms": latency_ms,
            "answer": answer_text,
            "citations": citations,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"{type(exc).__name__}: {exc}",
        ) from exc
