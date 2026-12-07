import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  GitMerge,
  Info,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ApiError,
  executeDenseRagRetrieve,
  executeSearch,
  fetchEvaluation,
  fetchRagStatus,
  generateRagAnswer,
} from '../services/api';
import type {
  DenseChunkResult,
  DenseRetrievalResponse,
  EvaluationMetrics,
  EvaluationResponse,
  RagGenerateResponse,
  RagStatusResponse,
  RetrievalMode,
  SearchResponse,
  SearchResult,
} from '../types/stair';

interface RagComparisonLabProps {
  onOpenSection: (sectionId: string, highlightQuery?: string) => void;
}

interface LaneError {
  title: string;
  message: string;
  diagnostics?: string;
}

interface SearchLaneState {
  data: SearchResponse | null;
  isLoading: boolean;
  error: LaneError | null;
  latencyMs: number | null;
}

interface DenseLaneState {
  data: DenseRetrievalResponse | null;
  isLoading: boolean;
  error: LaneError | null;
  latencyMs: number | null;
}

interface GenerationState {
  data: RagGenerateResponse | null;
  isLoading: boolean;
  error: LaneError | null;
}

const SAMPLE_LAB_QUERIES = [
  'How do convolutional neural networks process multiple input channels?',
  'How does scaled dot-product attention work in Transformers?',
  'Why does batch normalization stabilize deep neural network training?',
];

const METRIC_ROWS: Array<{
  key: keyof EvaluationMetrics;
  label: string;
}> = [
  { key: 'recall_at_1', label: 'Recall@1' },
  { key: 'recall_at_3', label: 'Recall@3' },
  { key: 'recall_at_5', label: 'Recall@5' },
  { key: 'recall_at_10', label: 'Recall@10' },
  { key: 'mrr', label: 'MRR' },
];

const EVAL_BAR_COLORS: Record<'bm25' | 'semantic' | 'hybrid', string> = {
  bm25: 'bg-accent',
  semantic: 'bg-teal-600',
  hybrid: 'bg-amber-600',
};

function toLaneError(err: unknown, label: string): LaneError {
  if (err instanceof ApiError) {
    return {
      title:
        err.kind === 'timeout'
          ? `${label} Timed Out`
          : err.kind === 'http'
            ? `${label} HTTP Error${err.status ? ` (${err.status})` : ''}`
            : `${label} Network Error`,
      message: err.message,
      diagnostics: err.diagnostics,
    };
  }
  return {
    title: `${label} Error`,
    message: err instanceof Error ? err.message : 'Unexpected failure.',
  };
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const RagComparisonLab: React.FC<RagComparisonLabProps> = ({
  onOpenSection,
}) => {
  const [query, setQuery] = useState('');
  const [topK, setTopK] = useState(5);
  const [ragRetriever, setRagRetriever] = useState<'dense_semantic' | 'stair_hybrid'>(
    'dense_semantic'
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const [bm25Lane, setBm25Lane] = useState<SearchLaneState>({
    data: null,
    isLoading: false,
    error: null,
    latencyMs: null,
  });
  const [denseLane, setDenseLane] = useState<DenseLaneState>({
    data: null,
    isLoading: false,
    error: null,
    latencyMs: null,
  });
  const [hybridLane, setHybridLane] = useState<SearchLaneState>({
    data: null,
    isLoading: false,
    error: null,
    latencyMs: null,
  });
  const [generation, setGeneration] = useState<GenerationState>({
    data: null,
    isLoading: false,
    error: null,
  });

  const [ragStatus, setRagStatus] = useState<RagStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  const bm25AbortRef = useRef<AbortController | null>(null);
  const denseAbortRef = useRef<AbortController | null>(null);
  const hybridAbortRef = useRef<AbortController | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchRagStatus(controller.signal)
      .then((res) => setRagStatus(res))
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setStatusError(
          err instanceof Error ? err.message : 'Unable to check RAG LLM status.'
        );
      });

    fetchEvaluation(controller.signal)
      .then((res) => setEvaluation(res))
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setEvalError(
          err instanceof Error ? err.message : 'Unable to load evaluation benchmarks.'
        );
      });

    return () => {
      controller.abort();
      bm25AbortRef.current?.abort();
      denseAbortRef.current?.abort();
      hybridAbortRef.current?.abort();
      genAbortRef.current?.abort();
    };
  }, []);

  const runSearchLane = useCallback(
    async (
      targetQuery: string,
      mode: RetrievalMode,
      k: number,
      abortRef: React.MutableRefObject<AbortController | null>,
      setLane: React.Dispatch<React.SetStateAction<SearchLaneState>>
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLane({ data: null, isLoading: true, error: null, latencyMs: null });
      const started = performance.now();

      try {
        const res = await executeSearch(
          { query: targetQuery, mode, top_k: k },
          controller.signal
        );
        setLane({
          data: res,
          isLoading: false,
          error: null,
          latencyMs: Math.round(performance.now() - started),
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLane({
          data: null,
          isLoading: false,
          error: toLaneError(err, mode),
          latencyMs: null,
        });
      }
    },
    []
  );

  const runDenseLane = useCallback(
    async (targetQuery: string, k: number) => {
      denseAbortRef.current?.abort();
      const controller = new AbortController();
      denseAbortRef.current = controller;

      setDenseLane({ data: null, isLoading: true, error: null, latencyMs: null });
      const started = performance.now();

      try {
        const res = await executeDenseRagRetrieve(
          { query: targetQuery, top_k: k },
          controller.signal
        );
        setDenseLane({
          data: res,
          isLoading: false,
          error: null,
          latencyMs: Math.round(performance.now() - started),
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setDenseLane({
          data: null,
          isLoading: false,
          error: toLaneError(err, 'Dense Semantic'),
          latencyMs: null,
        });
      }
    },
    []
  );

  const runRagGeneration = useCallback(
    async (
      targetQuery: string,
      k: number,
      retriever: 'dense_semantic' | 'stair_hybrid'
    ) => {
      genAbortRef.current?.abort();
      const controller = new AbortController();
      genAbortRef.current = controller;

      setGeneration({ data: null, isLoading: true, error: null });

      try {
        const res = await generateRagAnswer(
          { query: targetQuery, top_k: k, retriever },
          controller.signal
        );
        setGeneration({ data: res, isLoading: false, error: null });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setGeneration({
          data: null,
          isLoading: false,
          error: toLaneError(err, 'RAG Generation'),
        });
      }
    },
    []
  );

  const runAllSystems = useCallback(
    (targetQuery: string, k: number, retriever: 'dense_semantic' | 'stair_hybrid') => {
      const trimmed = targetQuery.trim();
      if (trimmed.length < 2) {
        setValidationError('Enter at least 2 characters to run the comparison.');
        return;
      }
      setValidationError(null);

      void Promise.all([
        runSearchLane(trimmed, 'BM25', k, bm25AbortRef, setBm25Lane),
        runDenseLane(trimmed, k),
        runSearchLane(trimmed, 'Hybrid', k, hybridAbortRef, setHybridLane),
        runRagGeneration(trimmed, k, retriever),
      ]);
    },
    [runDenseLane, runRagGeneration, runSearchLane]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAllSystems(query, topK, ragRetriever);
  };

  // Cross-system rank maps by section_id
  const bm25RankMap = new Map<string, number>();
  bm25Lane.data?.results.forEach((r) => bm25RankMap.set(r.section_id, r.rank));

  const denseRankMap = new Map<string, number>();
  denseLane.data?.results.forEach((r) => {
    if (!denseRankMap.has(r.section_id)) {
      denseRankMap.set(r.section_id, r.rank);
    }
  });

  const hybridRankMap = new Map<string, number>();
  hybridLane.data?.results.forEach((r) => hybridRankMap.set(r.section_id, r.rank));

  const allThreeReady = Boolean(bm25Lane.data && denseLane.data && hybridLane.data);

  const allSectionIds = new Set<string>([
    ...bm25RankMap.keys(),
    ...denseRankMap.keys(),
    ...hybridRankMap.keys(),
  ]);

  let sharedAllThree = 0;
  let uniqueBm25 = 0;
  let uniqueDense = 0;
  let uniqueHybrid = 0;

  if (allThreeReady) {
    for (const secId of allSectionIds) {
      const inB = bm25RankMap.has(secId);
      const inD = denseRankMap.has(secId);
      const inH = hybridRankMap.has(secId);
      if (inB && inD && inH) sharedAllThree++;
      if (inB && !inD && !inH) uniqueBm25++;
      if (inD && !inB && !inH) uniqueDense++;
      if (inH && !inB && !inD) uniqueHybrid++;
    }
  }

  const hasAnyExportable = Boolean(
    bm25Lane.data || denseLane.data || hybridLane.data || generation.data
  );

  const handleExportJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      query: query.trim(),
      top_k: topK,
      systems: {
        bm25_baseline: bm25Lane.data,
        dense_semantic_rag: denseLane.data,
        stair_v4_hybrid: hybridLane.data,
      },
      rag_generation: generation.data,
      retrieval_evaluation_111q: evaluation?.methods ?? null,
    };
    downloadFile(
      'stair-vs-rag-comparison.json',
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const handleExportMarkdown = () => {
    const lines: string[] = [
      `# STAIR V4 vs RAG Comparison Report`,
      ``,
      `- **Query:** ${query.trim()}`,
      `- **Top K:** ${topK}`,
      `- **Exported:** ${new Date().toISOString()}`,
      ``,
    ];

    if (bm25Lane.data) {
      lines.push(`## 1. BM25 Baseline (${bm25Lane.latencyMs ?? '—'} ms)`);
      bm25Lane.data.results.forEach((r) => {
        lines.push(
          `- **#${r.rank}** ${r.title} (\`${r.section_id}\`, p. ${r.page}) — BM25 #${r.bm25_rank}`
        );
      });
      lines.push('');
    }

    if (denseLane.data) {
      lines.push(
        `## 2. Dense Semantic / RAG Retriever (${denseLane.latencyMs ?? '—'} ms)`
      );
      denseLane.data.results.forEach((r) => {
        lines.push(
          `- **#${r.rank}** ${r.title} (\`${r.section_id}\`, p. ${r.page}) — cosine similarity \`${r.similarity_score.toFixed(4)}\``
        );
      });
      lines.push('');
    }

    if (hybridLane.data) {
      lines.push(`## 3. STAIR V4 Hybrid (${hybridLane.latencyMs ?? '—'} ms)`);
      hybridLane.data.results.forEach((r) => {
        lines.push(
          `- **#${r.rank}** ${r.title} (\`${r.section_id}\`, p. ${r.page}) — BM25 #${r.bm25_rank}, Semantic #${r.semantic_rank ?? '—'}`
        );
      });
      lines.push('');
    }

    if (generation.data) {
      lines.push(`## 4. RAG Generated Answer (${generation.data.retriever})`);
      if (generation.data.generated && generation.data.answer) {
        lines.push(`Model: ${generation.data.provider} / ${generation.data.model}`);
        lines.push('');
        lines.push(generation.data.answer);
      } else {
        lines.push(generation.data.reason ?? 'Generation not configured.');
      }
      lines.push('');
    }

    downloadFile(
      'stair-vs-rag-comparison.md',
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const renderCrossBadges = (sectionId: string, currentSystem: 'bm25' | 'dense' | 'hybrid') => {
    if (!allThreeReady) return null;
    const bRank = bm25RankMap.get(sectionId);
    const dRank = denseRankMap.get(sectionId);
    const hRank = hybridRankMap.get(sectionId);

    const pills: React.ReactNode[] = [];
    if (currentSystem !== 'bm25' && bRank !== undefined) {
      pills.push(
        <span
          key="b"
          className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent"
        >
          BM25 #{bRank}
        </span>
      );
    }
    if (currentSystem !== 'dense' && dRank !== undefined) {
      pills.push(
        <span
          key="d"
          className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-800 ring-1 ring-teal-200"
        >
          Dense #{dRank}
        </span>
      );
    }
    if (currentSystem !== 'hybrid' && hRank !== undefined) {
      pills.push(
        <span
          key="h"
          className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800 ring-1 ring-amber-200"
        >
          STAIR #{hRank}
        </span>
      );
    }

    if (pills.length === 0) {
      return (
        <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted ring-1 ring-border">
          Unique here
        </span>
      );
    }

    return <div className="flex flex-wrap items-center gap-1">{pills}</div>;
  };

  const renderAnswerWithClickableCitations = (
    answer: string,
    citations: RagGenerateResponse['citations']
  ) => {
    const citationByIdx = new Map(citations.map((c) => [c.index, c]));
    const parts = answer.split(/(\[\d+\])/g);

    return parts.map((part, idx) => {
      const match = part.match(/^\[(\d+)\]$/);
      if (match) {
        const num = Number(match[1]);
        const cited = citationByIdx.get(num);
        if (cited) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenSection(cited.section_id, query)}
              title={`Inspect [${num}] ${cited.title} (p. ${cited.page})`}
              className="mx-0.5 inline-flex items-center rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent ring-1 ring-accent-border transition-colors hover:bg-accent hover:text-white"
            >
              [{num}]
            </button>
          );
        }
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const isAnyRunning =
    bm25Lane.isLoading ||
    denseLane.isLoading ||
    hybridLane.isLoading ||
    generation.isLoading;

  const renderSectionLaneCard = (
    item: SearchResult,
    system: 'bm25' | 'hybrid',
    activeQuery: string
  ) => (
    <article
      key={`${system}-${item.section_id}-${item.rank}`}
      className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(20,23,26,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded px-2 py-0.5 font-mono text-xs font-semibold text-white ${
              system === 'hybrid' ? 'bg-amber-700' : 'bg-accent'
            }`}
          >
            #{item.rank}
          </span>
          {renderCrossBadges(item.section_id, system)}
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <FileText className="h-3 w-3" />
          p. {item.page}
        </span>
      </div>

      <h3 className="mt-2.5 font-serif text-base font-semibold leading-snug text-ink">
        {item.title}
      </h3>
      <p className="mt-1 truncate font-mono text-[10px] text-ink-muted">
        {item.section_id}
        {item.chapter ? ` · ${item.chapter}` : ''}
      </p>

      <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-ink-secondary">
        {item.matched_passage}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <span className="font-mono text-[10px] text-ink-muted">
          BM25 #{item.bm25_rank}
          {item.semantic_rank !== null ? ` · Sem #${item.semantic_rank}` : ''}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenSection(item.section_id, activeQuery)}
            className="inline-flex items-center gap-1 rounded border border-border bg-canvas px-2 py-1 text-[11px] font-semibold text-ink hover:border-border-strong hover:bg-surface"
          >
            <BookOpen className="h-3 w-3 text-accent" />
            Read
          </button>
          <a
            href={item.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent-soft"
          >
            PDF
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );

  const renderDenseCard = (item: DenseChunkResult, activeQuery: string) => (
    <article
      key={`dense-${item.chunk_index}-${item.rank}`}
      className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_3px_rgba(20,23,26,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-teal-700 px-2 py-0.5 font-mono text-xs font-semibold text-white">
            #{item.rank}
          </span>
          <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
            cos {item.similarity_score.toFixed(4)}
          </span>
          {renderCrossBadges(item.section_id, 'dense')}
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <FileText className="h-3 w-3" />
          p. {item.page}
        </span>
      </div>

      <h3 className="mt-2.5 font-serif text-base font-semibold leading-snug text-ink">
        {item.title}
      </h3>
      <p className="mt-1 truncate font-mono text-[10px] text-ink-muted">
        {item.section_id}
        {item.chunk_number !== null ? ` · chunk ${item.chunk_number}` : ''}
        {item.chapter ? ` · ${item.chapter}` : ''}
      </p>

      <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-ink-secondary">
        {item.chunk_text}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <span className="font-mono text-[10px] text-ink-muted">
          Chunk idx #{item.chunk_index}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenSection(item.section_id, activeQuery)}
            className="inline-flex items-center gap-1 rounded border border-border bg-canvas px-2 py-1 text-[11px] font-semibold text-ink hover:border-border-strong hover:bg-surface"
          >
            <BookOpen className="h-3 w-3 text-accent" />
            Read
          </button>
          <a
            href={item.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent-soft"
          >
            PDF
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );

  return (
    <section className="animate-fade-up space-y-8">
      {/* 1. Header & System Comparison Overview */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-accent">
              Experimental Research Lab
            </p>
            <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              STAIR V4 vs. RAG — Comparative Evaluation Lab
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              disabled={!hasAnyExportable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary shadow-sm transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              disabled={!hasAnyExportable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary shadow-sm transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Export Markdown
            </button>
          </div>
        </div>

        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-secondary">
          Compare lexical section retrieval (<strong>BM25 Baseline</strong>),
          chunk-level vector retrieval + optional LLM synthesis (
          <strong>Dense Semantic / RAG</strong>), and structure-aware RRF fusion
          (<strong>STAIR V4 Hybrid</strong>) across 777 textbook sections and
          2,303 semantic chunks.
        </p>

        {/* System Comparison Overview Cards */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-accent">
                System 1 · Lexical
              </span>
              <Layers className="h-4 w-4 text-accent" />
            </div>
            <h2 className="mt-2.5 font-serif text-base font-semibold text-ink">
              BM25 Baseline
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              BM25Okapi over structured section fields (title, parent, chapter,
              hierarchy path, full text) across 777 sections.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-teal-800 ring-1 ring-teal-200">
                System 2 · Vector RAG
              </span>
              <Cpu className="h-4 w-4 text-teal-700" />
            </div>
            <h2 className="mt-2.5 font-serif text-base font-semibold text-ink">
              Dense Semantic / RAG Retriever
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Cosine similarity over 2,303 precomputed{' '}
              <code className="font-mono text-[11px]">all-MiniLM-L6-v2</code>{' '}
              (384d) chunks, optionally paired with grounded LLM generation.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-800 ring-1 ring-amber-200">
                System 3 · RRF Fusion
              </span>
              <GitMerge className="h-4 w-4 text-amber-700" />
            </div>
            <h2 className="mt-2.5 font-serif text-base font-semibold text-ink">
              STAIR V4 Hybrid
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Reciprocal Rank Fusion (0.90 BM25 + 0.10 Semantic, k=60) combining
              exact terminology with chunk-level semantic signals.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Query Input & Experiment Controls */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border bg-surface p-3 shadow-[0_2px_12px_-4px_rgba(20,23,26,0.06)] sm:p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter a technical query to evaluate all 3 retrieval systems..."
              aria-label="RAG Comparison Lab query"
              maxLength={1000}
              className="w-full rounded-xl border border-border bg-canvas/60 py-3 pl-11 pr-10 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/15 sm:text-base"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear lab query"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:bg-border/60 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Top K results"
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="h-[46px] rounded-xl border border-border bg-canvas px-3 font-mono text-xs font-semibold text-ink focus:border-accent focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => (
                <option key={k} value={k}>
                  Top {k}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={isAnyRunning || query.trim().length < 2}
              className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-ink-muted/40"
            >
              {isAnyRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running Lab...</span>
                </>
              ) : (
                <>
                  <FlaskConical className="h-4 w-4" />
                  <span>Run Comparison</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-ink-muted">
              Sample queries:
            </span>
            {SAMPLE_LAB_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setQuery(sample);
                  runAllSystems(sample, topK, ragRetriever);
                }}
                className="rounded-full border border-border bg-canvas/70 px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[11px] text-ink-muted">RAG Evidence:</span>
            <select
              aria-label="Evidence retriever for RAG generation"
              value={ragRetriever}
              onChange={(e) => {
                const next = e.target.value as 'dense_semantic' | 'stair_hybrid';
                setRagRetriever(next);
                if (query.trim().length >= 2 && (bm25Lane.data || denseLane.data)) {
                  void runRagGeneration(query.trim(), topK, next);
                }
              }}
              className="rounded-lg border border-border bg-canvas px-2 py-1 font-mono text-[11px] font-medium text-ink focus:border-accent focus:outline-none"
            >
              <option value="dense_semantic">Dense Semantic Chunks</option>
              <option value="stair_hybrid">STAIR V4 Hybrid Passages</option>
            </select>
          </div>
        </div>

        {validationError && (
          <p className="mt-2 text-xs text-amber-700" role="status">
            {validationError}
          </p>
        )}
      </form>

      {/* 3 & 4. Overlap Strip + 3-Way Live Retrieval & Passage Comparison */}
      {allThreeReady && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
              Shared Across All 3
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-emerald-950">
              {sharedAllThree}
            </p>
          </div>
          <div className="rounded-xl border border-accent-border bg-accent-soft/60 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
              Unique to BM25
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-ink">
              {uniqueBm25}
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/75 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-800">
              Unique to Dense RAG
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-teal-950">
              {uniqueDense}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
              Unique to STAIR Hybrid
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-amber-950">
              {uniqueHybrid}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Column 1: BM25 Baseline */}
        <div className="flex flex-col rounded-2xl border border-border bg-canvas/55 p-4">
          <div className="mb-3.5 flex items-center justify-between border-b border-border pb-3">
            <span className="rounded bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent ring-1 ring-accent-border">
              1. BM25 Baseline
            </span>
            <span className="font-mono text-[11px] text-ink-muted">
              {bm25Lane.isLoading
                ? 'Running...'
                : bm25Lane.latencyMs !== null
                  ? `${bm25Lane.latencyMs} ms`
                  : '777 sections'}
            </span>
          </div>

          {bm25Lane.isLoading && (
            <p className="py-8 text-center text-xs text-ink-muted">
              Scoring BM25 terms...
            </p>
          )}
          {!bm25Lane.isLoading && bm25Lane.error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <p className="font-semibold">{bm25Lane.error.title}</p>
              <p className="mt-1 text-red-800">{bm25Lane.error.message}</p>
              <button
                type="button"
                onClick={() =>
                  void runSearchLane(
                    query.trim(),
                    'BM25',
                    topK,
                    bm25AbortRef,
                    setBm25Lane
                  )
                }
                className="mt-2 inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-800"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}
          {!bm25Lane.isLoading && !bm25Lane.error && bm25Lane.data && (
            <div className="space-y-3">
              {bm25Lane.data.results.map((item) =>
                renderSectionLaneCard(item, 'bm25', bm25Lane.data!.query)
              )}
            </div>
          )}
          {!bm25Lane.isLoading && !bm25Lane.error && !bm25Lane.data && (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface/50 px-4 py-10 text-center text-xs text-ink-muted">
              Run a query to inspect BM25 Baseline results.
            </p>
          )}
        </div>

        {/* Column 2: Dense Semantic / RAG Retriever */}
        <div className="flex flex-col rounded-2xl border border-border bg-canvas/55 p-4">
          <div className="mb-3.5 flex items-center justify-between border-b border-border pb-3">
            <span className="rounded bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
              2. Dense Semantic / RAG
            </span>
            <span className="font-mono text-[11px] text-ink-muted">
              {denseLane.isLoading
                ? 'Running...'
                : denseLane.latencyMs !== null
                  ? `${denseLane.latencyMs} ms`
                  : '2,303 chunks'}
            </span>
          </div>

          {denseLane.isLoading && (
            <p className="py-8 text-center text-xs text-teal-800">
              Encoding query &amp; scoring 2,303 chunks...
            </p>
          )}
          {!denseLane.isLoading && denseLane.error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <p className="font-semibold">{denseLane.error.title}</p>
              <p className="mt-1 text-red-800">{denseLane.error.message}</p>
              <button
                type="button"
                onClick={() => void runDenseLane(query.trim(), topK)}
                className="mt-2 inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-800"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}
          {!denseLane.isLoading && !denseLane.error && denseLane.data && (
            <div className="space-y-3">
              {denseLane.data.results.map((item) =>
                renderDenseCard(item, denseLane.data!.query)
              )}
            </div>
          )}
          {!denseLane.isLoading && !denseLane.error && !denseLane.data && (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface/50 px-4 py-10 text-center text-xs text-ink-muted">
              Run a query to inspect Dense Semantic chunk retrieval.
            </p>
          )}
        </div>

        {/* Column 3: STAIR V4 Hybrid */}
        <div className="flex flex-col rounded-2xl border border-border bg-canvas/55 p-4">
          <div className="mb-3.5 flex items-center justify-between border-b border-border pb-3">
            <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
              <Sparkles className="h-3 w-3" />
              3. STAIR V4 Hybrid
            </span>
            <span className="font-mono text-[11px] text-ink-muted">
              {hybridLane.isLoading
                ? 'Running...'
                : hybridLane.latencyMs !== null
                  ? `${hybridLane.latencyMs} ms`
                  : '0.90 / 0.10 RRF'}
            </span>
          </div>

          {hybridLane.isLoading && (
            <p className="py-8 text-center text-xs text-amber-800">
              Running RRF fusion (BM25 + Semantic)...
            </p>
          )}
          {!hybridLane.isLoading && hybridLane.error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <p className="font-semibold">{hybridLane.error.title}</p>
              <p className="mt-1 text-red-800">{hybridLane.error.message}</p>
              <button
                type="button"
                onClick={() =>
                  void runSearchLane(
                    query.trim(),
                    'Hybrid',
                    topK,
                    hybridAbortRef,
                    setHybridLane
                  )
                }
                className="mt-2 inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-800"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}
          {!hybridLane.isLoading && !hybridLane.error && hybridLane.data && (
            <div className="space-y-3">
              {hybridLane.data.results.map((item) =>
                renderSectionLaneCard(item, 'hybrid', hybridLane.data!.query)
              )}
            </div>
          )}
          {!hybridLane.isLoading && !hybridLane.error && !hybridLane.data && (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface/50 px-4 py-10 text-center text-xs text-ink-muted">
              Run a query to inspect STAIR V4 Hybrid RRF results.
            </p>
          )}
        </div>
      </div>

      {/* 5 & 6. RAG Answer Generation & Source Citation Navigation */}
      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                Phase 2 · Grounded RAG Answer Synthesis
              </h2>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Clearly separates LLM-synthesized prose from verbatim retrieved
              textbook evidence.
            </p>
          </div>

          {ragStatus && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
                ragStatus.configured
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-canvas text-ink-secondary ring-1 ring-border'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ragStatus.configured ? 'bg-emerald-600' : 'bg-ink-muted'
                }`}
              />
              {ragStatus.configured
                ? `${ragStatus.provider} · ${ragStatus.model}`
                : 'LLM Not Configured (Retrieval-Only Mode)'}
            </span>
          )}
        </div>

        {statusError && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {statusError}
          </div>
        )}

        {generation.isLoading && (
          <div className="mt-4 flex items-center gap-2 text-xs text-ink-secondary">
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
            <span>Preparing RAG synthesis and citations...</span>
          </div>
        )}

        {!generation.isLoading && generation.error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <div>
                <p className="font-semibold">{generation.error.title}</p>
                <p className="mt-1 text-red-800">{generation.error.message}</p>
              </div>
            </div>
          </div>
        )}

        {!generation.isLoading && !generation.error && generation.data && (
          <div className="mt-4 space-y-5">
            {generation.data.generated && generation.data.answer ? (
              <div className="rounded-xl border border-accent-border bg-accent-soft/35 p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-accent">
                  <span className="font-semibold uppercase tracking-wider">
                    Generated Answer (Evidence-Grounded)
                  </span>
                  <span>
                    {generation.data.provider} · {generation.data.model} ·{' '}
                    {generation.data.latency_ms} ms
                  </span>
                </div>
                <div className="whitespace-pre-line text-sm leading-relaxed text-ink">
                  {renderAnswerWithClickableCitations(
                    generation.data.answer,
                    generation.data.citations
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-canvas p-4">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div className="text-xs leading-relaxed text-ink-secondary">
                  <p className="font-semibold text-ink">
                    RAG Answer Generation Unavailable (Retrieval Comparison Active)
                  </p>
                  <p className="mt-1">{generation.data.reason}</p>
                  {ragStatus && (
                    <p className="mt-2 font-mono text-[11px] text-ink-muted">
                      Supported backend environment variables:{' '}
                      {ragStatus.supported_env_vars.join(' | ')}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Numbered Source Citations */}
            <div>
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Retrieved Evidence Context ({generation.data.citations.length}{' '}
                numbered sources ·{' '}
                {generation.data.retriever === 'stair_hybrid'
                  ? 'STAIR V4 Hybrid'
                  : 'Dense Semantic'}
                )
              </h3>
              <div className="grid gap-2.5 md:grid-cols-2">
                {generation.data.citations.map((cit) => (
                  <div
                    key={cit.index}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border bg-canvas/55 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          [{cit.index}]
                        </span>
                        <span className="truncate font-serif text-sm font-semibold text-ink">
                          {cit.title}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-ink-muted">
                        {cit.section_id} · PDF p. {cit.page}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenSection(cit.section_id, query)}
                        className="rounded border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-ink hover:bg-canvas"
                      >
                        Read
                      </button>
                      <a
                        href={cit.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border border-border-strong bg-surface px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent-soft"
                      >
                        PDF
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {!generation.isLoading && !generation.error && !generation.data && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-dashed border-border-strong bg-canvas/55 p-4 text-xs text-ink-secondary">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
            <div>
              {ragStatus?.configured ? (
                <p>
                  LLM provider <strong>{ragStatus.provider}</strong> (
                  <code className="font-mono">{ragStatus.model}</code>) is ready.
                  Run a query above to synthesize an answer with numbered
                  textbook citations.
                </p>
              ) : (
                <p>
                  No LLM API credentials are configured on the backend. Run any
                  query above to compare BM25, Dense Semantic RAG, and STAIR V4
                  Hybrid retrieval and inspect the numbered evidence passages.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 7 & 8. Separate Retrieval Benchmarks (111 Questions) & Answer Evaluation Framework */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Retrieval Benchmark Charts */}
        <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-semibold text-ink">
                Retrieval Benchmarks (111 Questions)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              Saved Test Results
            </span>
          </div>

          {evalError && (
            <p className="mt-4 text-xs text-red-700">{evalError}</p>
          )}

          {evaluation && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                {evaluation.methods.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-sm ${EVAL_BAR_COLORS[m.id]}`}
                    />
                    <span className="text-ink-secondary">{m.label}</span>
                  </span>
                ))}
              </div>

              {METRIC_ROWS.map((row) => (
                <div key={row.key} className="space-y-1">
                  <div className="text-xs font-semibold text-ink">
                    {row.label}
                  </div>
                  <div className="space-y-1">
                    {evaluation.methods.map((m) => {
                      const val = m.metrics[row.key];
                      const pct = val !== null ? Math.min(val * 100, 100) : 0;
                      return (
                        <div
                          key={`${row.key}-${m.id}`}
                          className="grid grid-cols-[110px_1fr_52px] items-center gap-2 text-[11px]"
                        >
                          <span className="truncate text-ink-muted">
                            {m.id === 'bm25'
                              ? 'BM25'
                              : m.id === 'semantic'
                                ? 'Semantic (RAG)'
                                : 'STAIR Hybrid'}
                          </span>
                          <div className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-border">
                            <div
                              className={`h-full rounded-full ${EVAL_BAR_COLORS[m.id]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-right font-mono font-semibold text-ink">
                            {val !== null ? `${(val * 100).toFixed(1)}%` : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RAG Answer-Generation Evaluation Framework */}
        <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3.5">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-accent" />
              <h2 className="font-serif text-lg font-semibold text-ink">
                RAG Answer Evaluation Framework
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                ragStatus?.answer_evaluation_framework.evaluated
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-canvas text-ink-muted ring-1 ring-border'
              }`}
            >
              {ragStatus?.answer_evaluation_framework.evaluated
                ? 'Evaluated'
                : 'Awaiting Batch Evaluation'}
            </span>
          </div>

          {ragStatus && (
            <div className="mt-4 space-y-3">
              <p className="text-xs leading-relaxed text-ink-secondary">
                {ragStatus.answer_evaluation_framework.note}
              </p>

              <div className="space-y-2.5">
                {ragStatus.answer_evaluation_framework.dimensions.map((dim) => (
                  <div
                    key={dim.id}
                    className="rounded-xl border border-border bg-canvas/55 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <CheckCircle2 className="h-3.5 w-3.5 text-ink-muted" />
                        {dim.label}
                      </span>
                      <span className="rounded bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted ring-1 ring-border">
                        {dim.score !== null
                          ? dim.unit === 'ms'
                            ? `${dim.score} ms`
                            : `${(dim.score * 100).toFixed(1)}%`
                          : dim.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                      {dim.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
