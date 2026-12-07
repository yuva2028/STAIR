# STAIR V4 Frontend

Web interface for **STAIR V4 (Structure-Aware Intelligent Retrieval)**, built with React, TypeScript, Vite, Tailwind CSS, and Lucide React.

## Prerequisites

- **Node.js** 18+ and **npm**
- Running **STAIR V4 FastAPI backend** on `http://127.0.0.1:8000`

## Installation

1. Navigate to the `frontend` directory:

   ```bash
   cd STAIR_V4/frontend
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

## Running the Backend & Frontend

### 1. Start the FastAPI Backend

From the `STAIR_V4` directory (using the Python virtual environment with `backend_requirements.txt` installed):

```bash
uvicorn backend:app --host 127.0.0.1 --port 8000
```

### 2. Start the Frontend Development Server

From `STAIR_V4/frontend`:

```bash
npm run dev
```

The application will be available at `http://127.0.0.1:5173` (or `http://localhost:5173`).

## Optional Configuration

To point the frontend at a different backend URL, create a `.env` file in `STAIR_V4/frontend/`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

## Production Build

```bash
npm run build
npm run preview
```

## Features

- **Real-time FastAPI Integration**: Queries `GET /api/health`, `GET /api/config`, and `POST /api/search`.
- **BM25 & Hybrid Retrieval**: Defaults to `BM25` lexical search with one-click switching to `Hybrid` (BM25 + Semantic RRF).
- **Top-K Control**: Select between `1` and `10` ranked section results.
- **Structure-Aware Result Cards**: Displays section title, copyable section ID, chapter, parent section, full hierarchy breadcrumbs, matched passage with query-term highlighting, BM25/Semantic ranks, and direct PDF page links.
- **Search History**: Persists recent searches in browser `localStorage` for one-click replay.
- **Retrieval-Only Design**: Displays verbatim indexed passages without generative answers.
