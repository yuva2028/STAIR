export type RetrievalMode = 'BM25' | 'Hybrid';

export interface HealthResponse {
  status: string;
  sections: number;
  semantic_chunks: number;
  embedding_dimensions: number;
  embedding_model: string;
}

export interface ConfigResponse {
  project: string;
  version: string;
  sections: number;
  retrieval_modes: RetrievalMode[];
  default_mode: RetrievalMode;
  embedding_model: string;
}

export interface SearchRequest {
  query: string;
  mode: RetrievalMode;
  top_k: number;
}

export interface SearchResult {
  rank: number;
  section_id: string;
  title: string;
  parent_title: string | null;
  chapter: string | null;
  hierarchy: string[];
  page: number;
  end_page: number;
  pdf_url: string;
  bm25_rank: number;
  semantic_rank: number | null;
  matched_passage: string;
}

export interface SearchResponse {
  query: string;
  mode: RetrievalMode;
  total_results: number;
  results: SearchResult[];
}

export interface SectionDetailResponse {
  section_id: string;
  title: string;
  chapter_title: string | null;
  parent_title: string | null;
  hierarchy_path: string[];
  page: number;
  end_page: number;
  pdf_url: string;
  text: string;
}

export interface EvaluationMetrics {
  recall_at_1: number | null;
  recall_at_3: number | null;
  recall_at_5: number | null;
  recall_at_10: number | null;
  mrr: number | null;
}

export interface EvaluationMethodResult {
  id: 'bm25' | 'semantic' | 'hybrid';
  label: string;
  source_file: string;
  available: boolean;
  error: string | null;
  num_questions: number | null;
  weights: {
    bm25_weight: number;
    semantic_weight: number;
  } | null;
  metrics: EvaluationMetrics;
}

export interface EvaluationResponse {
  dataset: {
    sections: number;
    semantic_chunks: number;
    test_questions: number | null;
    validation_questions: number | null;
  };
  config: {
    embedding_model: string | null;
    embedding_dimensions: number | null;
    bm25_weight: number;
    semantic_weight: number;
    rrf_constant: number;
    recommended_default: string;
  };
  methods: EvaluationMethodResult[];
}

export interface DenseChunkResult {
  rank: number;
  chunk_index: number;
  chunk_number: number | null;
  section_id: string;
  title: string;
  parent_title: string | null;
  chapter: string | null;
  hierarchy: string[];
  page: number;
  end_page: number;
  pdf_url: string;
  similarity_score: number;
  chunk_text: string;
}

export interface DenseRetrievalResponse {
  query: string;
  method: string;
  embedding_model: string;
  total_chunks_searched: number;
  total_results: number;
  latency_ms: number;
  results: DenseChunkResult[];
}

export interface AnswerEvalDimension {
  id: string;
  label: string;
  description: string;
  status: string;
  score: number | null;
  unit: 'ratio' | 'ms';
}

export interface RagStatusResponse {
  configured: boolean;
  provider: string | null;
  model: string | null;
  base_url_host: string | null;
  supported_env_vars: string[];
  answer_evaluation_framework: {
    evaluated: boolean;
    dataset_questions: number;
    note: string;
    dimensions: AnswerEvalDimension[];
  };
}

export interface RagCitation {
  index: number;
  section_id: string;
  title: string;
  chapter: string | null;
  page: number;
  end_page: number;
  pdf_url: string;
  passage: string;
}

export interface RagGenerateResponse {
  query: string;
  retriever: 'dense_semantic' | 'stair_hybrid';
  configured: boolean;
  generated: boolean;
  provider: string | null;
  model: string | null;
  reason: string | null;
  latency_ms: number | null;
  answer: string | null;
  citations: RagCitation[];
}

export interface SearchHistoryItem {
  id: string;
  query: string;
  mode: RetrievalMode;
  top_k: number;
  total_results: number;
  timestamp: string;
}

export type ActiveView =
  | 'search'
  | 'compare'
  | 'rag_lab'
  | 'evaluation'
  | 'about';
