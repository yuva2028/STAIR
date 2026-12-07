# STAIR V4 — Structure-Aware Intelligent Retrieval

**Live Demo:** https://frontend-six-gamma-6m2v9ikhn9.vercel.app/

STAIR (Structure-Aware Intelligent Retrieval) is a document retrieval system built around the *Dive into Deep Learning* (D2L) textbook. It combines lexical and semantic retrieval while preserving the textbook's chapter and section structure, helping users locate relevant material and navigate directly to its source.

## Features

- **BM25 Search:** Lexical retrieval for exact terms and keyword-focused queries.
- **Semantic Search:** Sentence Transformer embeddings to retrieve conceptually related passages.
- **Hybrid Search:** Combines BM25 and semantic rankings using Reciprocal Rank Fusion (RRF).
- **Structure-Aware Results:** Displays chapter hierarchy, section titles, passages, and PDF page references.
- **BM25 vs. Hybrid Comparison:** Shows shared results, BM25-only results, and hybrid-only discoveries.
- **Evaluation Dashboard:** Reports retrieval metrics against a benchmark of 111 questions.
- **Search History:** Keeps recent queries available in the interface.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite |
| Backend | Python, FastAPI |
| Lexical Retrieval | BM25 |
| Semantic Retrieval | Sentence Transformers |
| Embedding Model | all-MiniLM-L6-v2 |
| Hybrid Ranking | Reciprocal Rank Fusion (RRF) |
| Deployment | Vercel, Railway |
| Version Control | Git, GitHub |

## Corpus

- **777** structured sections
- **2,303** semantic chunks
- **384** embedding dimensions
- Embedding model: `sentence-transformers/all-MiniLM-L6-v2`

## Retrieval Evaluation

The retrieval benchmark contains 111 questions.

| Metric | BM25 | Hybrid |
|---|---:|---:|
| Recall@1 | 0.2973 | 0.2793 |
| Recall@3 | 0.5315 | 0.5405 |
| Recall@5 | 0.5856 | 0.5856 |
| Recall@10 | 0.6306 | 0.6577 |
| MRR | 0.4209 | 0.4120 |

### Observations

- BM25 performs better at Recall@1 and MRR.
- Hybrid retrieval performs better at Recall@3 and Recall@10.
- Both methods achieve the same Recall@5.
- Combining semantic and lexical retrieval can surface additional relevant sections, but does not outperform BM25 on every metric.

## System Architecture

User Query → React + Vite Frontend → FastAPI Backend → Retrieval Pipeline (BM25 / Semantic / Hybrid RRF) → Ranked Sections and Passages → Results and Source Navigation.

## Deployment

- **Frontend:** https://frontend-six-gamma-6m2v9ikhn9.vercel.app/
- **Backend:** https://stair-production.up.railway.app
- **Backend Health Check:** https://stair-production.up.railway.app/api/health

## Current Limitations

- Some extracted PDF passages retain formatting artefacts, such as concatenated words.
- Hybrid retrieval is not universally better than BM25; performance varies by metric and query.
- STAIR focuses on retrieving and displaying relevant source passages and sections. It does not currently generate LLM-written answers.

## Future Scope

- Improve PDF text preprocessing and extraction quality.
- Extend the indexed corpus to additional learning resources.
- Explore ranking improvements through further evaluation.
- Optionally add grounded answer generation while retaining source references.

## Source and Attribution

The source textbook is *Dive into Deep Learning* by Aston Zhang, Zachary C. Lipton, Mu Li, and Alexander J. Smola.

The textbook is available under the **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)** license.

- [Official D2L Project](https://d2l.ai/)
- [D2L GitHub Repository](https://github.com/d2l-ai/d2l-en)

## Author

**Yuvaraj HR**

- GitHub: https://github.com/yuva2028
- LinkedIn: https://linkedin.com/in/yuva22
