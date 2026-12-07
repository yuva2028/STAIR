# STAIR V4 — Structure-Aware Intelligent Retrieval

## Features
- Search across 777 D2L sections.
- BM25 keyword retrieval.
- Semantic retrieval with all-MiniLM-L6-v2.
- Optional hybrid Reciprocal Rank Fusion.
- Section hierarchy and original PDF references.
- Search result passage previews.

## Run

Install dependencies:

    pip install -r requirements.txt

Launch:

    python app.py

The first launch may download the pretrained embedding model.
The saved semantic embeddings do not need to be regenerated.

## Evaluation

Test results are saved under `results/`.
The BM25 and hybrid results are reported separately.

## Important

STAIR V4 is a section-retrieval application, not a generative
question-answering system.
