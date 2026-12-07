import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  GitCompare,
  Loader2,
  Minus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ApiError, executeSearch } from '../services/api';
import type { RetrievalMode, SearchResponse, SearchResult } from '../types/stair';
import { ResultsSkeleton } from './ResultsSkeleton';

interface CompareViewProps {
  onOpenSection: (sectionId: string, highlightQuery?: string) => void;
}

interface LaneState {
  response: SearchResponse | null;
  isLoading: boolean;
  error: { title: string; message: string; diagnostics?: string } | null;
  latencyMs: number | null;
}

const INITIAL_LANE_STATE: LaneState = {
  response: null,
  isLoading: false,
  error: null,
  latencyMs: null,
};

const COMPARE_SAMPLES = [
  'How do convolutional neural networks process multiple input channels?',
  'How does scaled dot-product attention work in Transformers?',
  'Why does batch normalization stabilize deep neural network training?',
];

export const CompareView: React.FC<CompareViewProps> = ({ onOpenSection }) => {
  const [query, setQuery] = useState('');
  const [topK, setTopK] = useState(5);
  const [bm25Lane, setBm25Lane] = useState<LaneState>(INITIAL_LANE_STATE);
  const [hybridLane, setHybridLane] = useState<LaneState>(INITIAL_LANE_STATE);
  const [validationError, setValidationError] = useState<string | null>(null);

  const bm25AbortRef = useRef<AbortController | null>(null);
  const hybridAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      bm25AbortRef.current?.abort();
      hybridAbortRef.current?.abort();
    };
  }, []);

  const runSingleLane = useCallback(
    async (
      targetQuery: string,
      mode: RetrievalMode,
      k: number,
      abortRef: React.MutableRefObject<AbortController | null>,
      setLane: React.Dispatch<React.SetStateAction<LaneState>>
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLane({
        response: null,
        isLoading: true,
        error: null,
        latencyMs: null,
      });

      const startedAt = performance.now();

      try {
        const res = await executeSearch(
          { query: targetQuery, mode, top_k: k },
          controller.signal
        );
        const elapsed = Math.round(performance.now() - startedAt);
        setLane({
          response: res,
          isLoading: false,
          error: null,
          latencyMs: elapsed,
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError) {
          setLane({
            response: null,
            isLoading: false,
            error: {
              title:
                err.kind === 'timeout'
                  ? `${mode} Request Timed Out`
                  : err.kind === 'http'
                    ? `${mode} HTTP Error${err.status ? ` (${err.status})` : ''}`
                    : `${mode} Network Error`,
              message: err.message,
              diagnostics: err.diagnostics,
            },
            latencyMs: null,
          });
        } else {
          setLane({
            response: null,
            isLoading: false,
            error: {
              title: `${mode} Error`,
              message: 'Unexpected error during comparison query.',
            },
            latencyMs: null,
          });
        }
      }
    },
    []
  );

  const runComparison = useCallback(
    (targetQuery: string, k: number) => {
      const trimmed = targetQuery.trim();
      if (trimmed.length < 2) {
        setValidationError('Enter at least 2 characters to compare retrieval modes.');
        return;
      }
      setValidationError(null);
      void Promise.all([
        runSingleLane(trimmed, 'BM25', k, bm25AbortRef, setBm25Lane),
        runSingleLane(trimmed, 'Hybrid', k, hybridAbortRef, setHybridLane),
      ]);
    },
    [runSingleLane]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runComparison(query, topK);
  };

  // Build rank lookup maps across both result lists for overlap & rank-delta badges
  const bm25RankMap = new Map<string, number>();
  const hybridRankMap = new Map<string, number>();

  bm25Lane.response?.results.forEach((r) => {
    bm25RankMap.set(r.section_id, r.rank);
  });
  hybridLane.response?.results.forEach((r) => {
    hybridRankMap.set(r.section_id, r.rank);
  });

  const bothReady = Boolean(bm25Lane.response && hybridLane.response);
  const sharedCount = bothReady
    ? (bm25Lane.response?.results.filter((r) =>
        hybridRankMap.has(r.section_id)
      ).length ?? 0)
    : 0;
  const bm25OnlyCount = bothReady
    ? (bm25Lane.response?.results.length ?? 0) - sharedCount
    : 0;
  const hybridOnlyCount = bothReady
    ? (hybridLane.response?.results.length ?? 0) - sharedCount
    : 0;

  const isAnyLoading = bm25Lane.isLoading || hybridLane.isLoading;

  const renderLaneCard = (
    item: SearchResult,
    laneMode: RetrievalMode,
    activeQuery: string
  ) => {
    const otherRank =
      laneMode === 'BM25'
        ? hybridRankMap.get(item.section_id)
        : bm25RankMap.get(item.section_id);
    const isShared = otherRank !== undefined;

    // Positive delta means Hybrid ranked this section higher (smaller rank number) than BM25
    const rankShift =
      laneMode === 'Hybrid' && otherRank !== undefined
        ? otherRank - item.rank
        : laneMode === 'BM25' && otherRank !== undefined
          ? item.rank - otherRank
          : null;

    const pageLabel =
      item.end_page > item.page
        ? `pp. ${item.page}–${item.end_page}`
        : `p. ${item.page}`;

    return (
      <article
        key={`${laneMode}-${item.section_id}-${item.rank}`}
        className={`rounded-xl border p-4 transition-colors ${
          isShared
            ? 'border-accent/30 bg-surface shadow-[0_1px_6px_rgba(30,58,138,0.06)]'
            : 'border-border bg-surface'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded px-2 py-0.5 font-mono text-xs font-semibold text-white ${
                laneMode === 'Hybrid' ? 'bg-amber-700' : 'bg-accent'
              }`}
            >
              #{item.rank}
            </span>

            {bothReady &&
              (isShared ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Shared
                </span>
              ) : (
                <span className="rounded bg-canvas px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary ring-1 ring-border">
                  {laneMode} Only
                </span>
              ))}

            {bothReady && isShared && rankShift !== null && (
              <span
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  rankShift > 0
                    ? 'bg-emerald-50 text-emerald-800'
                    : rankShift < 0
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-canvas text-ink-muted'
                }`}
              >
                {rankShift > 0 ? (
                  <>
                    <ArrowUp className="h-2.5 w-2.5" />+{rankShift} in Hybrid (BM25 #{laneMode === 'Hybrid' ? otherRank : item.rank})
                  </>
                ) : rankShift < 0 ? (
                  <>
                    <ArrowDown className="h-2.5 w-2.5" />
                    {rankShift} in Hybrid (BM25 #{laneMode === 'Hybrid' ? otherRank : item.rank})
                  </>
                ) : (
                  <>
                    <Minus className="h-2.5 w-2.5" />
                    Same rank (#{item.rank})
                  </>
                )}
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
            <FileText className="h-3 w-3" />
            {pageLabel}
          </span>
        </div>

        <h3 className="mt-2.5 font-serif text-base font-semibold leading-snug text-ink">
          {item.title}
        </h3>

        {item.chapter && (
          <p className="mt-1 truncate text-xs text-ink-muted">
            {item.chapter}
            {item.parent_title ? ` › ${item.parent_title}` : ''}
          </p>
        )}

        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink-secondary">
          {item.matched_passage}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-ink-muted">
            <span>BM25 #{item.bm25_rank}</span>
            {item.semantic_rank !== null && (
              <>
                <span>·</span>
                <span>Sem #{item.semantic_rank}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenSection(item.section_id, activeQuery)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface"
            >
              <BookOpen className="h-3 w-3 text-accent" />
              Read Section
            </button>
            <a
              href={item.pdf_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent-soft"
            >
              <span>PDF</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </article>
    );
  };

  const renderLaneColumn = (
    laneMode: RetrievalMode,
    lane: LaneState,
    onRetry: () => void
  ) => (
    <div className="flex flex-col rounded-2xl border border-border bg-canvas/55 p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
              laneMode === 'Hybrid'
                ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                : 'bg-accent-soft text-accent ring-1 ring-accent-border'
            }`}
          >
            {laneMode === 'Hybrid' && <Sparkles className="h-3 w-3" />}
            {laneMode}
          </span>
          <span className="text-xs text-ink-muted">
            {laneMode === 'BM25'
              ? 'Lexical baseline'
              : '0.90 BM25 + 0.10 Semantic RRF'}
          </span>
        </div>

        <div className="font-mono text-[11px] text-ink-muted">
          {lane.isLoading
            ? 'Running...'
            : lane.latencyMs !== null
              ? `${lane.latencyMs} ms`
              : ''}
        </div>
      </div>

      {lane.isLoading && (
        <div className="space-y-3">
          {laneMode === 'Hybrid' && (
            <p className="text-[11px] text-amber-800">
              Encoding query with all-MiniLM-L6-v2 (first load may take longer)...
            </p>
          )}
          <ResultsSkeleton count={Math.min(topK, 3)} />
        </div>
      )}

      {!lane.isLoading && lane.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 p-4 text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{lane.error.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-red-800">
                {lane.error.message}
              </p>
              {lane.error.diagnostics && (
                <p className="mt-1.5 break-all font-mono text-[10px] text-red-700">
                  {lane.error.diagnostics}
                </p>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100"
              >
                <RotateCcw className="h-3 w-3" />
                Retry {laneMode}
              </button>
            </div>
          </div>
        </div>
      )}

      {!lane.isLoading && !lane.error && lane.response && (
        <div className="space-y-3">
          {lane.response.results.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">
              No results returned for {laneMode}.
            </p>
          ) : (
            lane.response.results.map((item) =>
              renderLaneCard(item, laneMode, lane.response!.query)
            )
          )}
        </div>
      )}

      {!lane.isLoading && !lane.error && !lane.response && (
        <div className="rounded-xl border border-dashed border-border-strong bg-surface/50 px-4 py-10 text-center text-xs text-ink-muted">
          Submit a query above to inspect {laneMode} rankings.
        </div>
      )}
    </div>
  );

  return (
    <section className="animate-fade-up space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-accent">
          Mode Comparison
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          BM25 vs. Hybrid Retrieval
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Execute the same query in parallel against lexical BM25 and Hybrid
          Reciprocal Rank Fusion to observe shared hits, unique discoveries, and
          rank shifts.
        </p>
      </div>

      {/* Query Form */}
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
              placeholder="Enter a query to compare BM25 and Hybrid rankings..."
              aria-label="Comparison search query"
              maxLength={1000}
              className="w-full rounded-xl border border-border bg-canvas/60 py-3 pl-11 pr-10 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/15 sm:text-base"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear comparison query"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:bg-border/60 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Top results per mode"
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
              disabled={isAnyLoading || query.trim().length < 2}
              className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-ink-muted/40"
            >
              {isAnyLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Comparing...</span>
                </>
              ) : (
                <>
                  <GitCompare className="h-4 w-4" />
                  <span>Compare</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Sample chips */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="text-[11px] font-medium text-ink-muted">Try:</span>
          {COMPARE_SAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                runComparison(sample, topK);
              }}
              className="rounded-full border border-border bg-canvas/70 px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
            >
              {sample}
            </button>
          ))}
        </div>

        {validationError && (
          <p className="mt-2 text-xs text-amber-700" role="status">
            {validationError}
          </p>
        )}
      </form>

      {/* Overlap Summary Bar */}
      {bothReady && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              Shared Sections
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-emerald-950">
              {sharedCount}
            </p>
          </div>
          <div className="rounded-xl border border-accent-border bg-accent-soft/60 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              BM25-Only Results
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-ink">
              {bm25OnlyCount}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Hybrid-Only Discoveries
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-amber-950">
              {hybridOnlyCount}
            </p>
          </div>
        </div>
      )}

      {/* Side-by-side desktop / Stacked mobile comparison columns */}
      <div className="grid gap-5 lg:grid-cols-2">
        {renderLaneColumn('BM25', bm25Lane, () =>
          void runSingleLane(query.trim(), 'BM25', topK, bm25AbortRef, setBm25Lane)
        )}
        {renderLaneColumn('Hybrid', hybridLane, () =>
          void runSingleLane(
            query.trim(),
            'Hybrid',
            topK,
            hybridAbortRef,
            setHybridLane
          )
        )}
      </div>
    </section>
  );
};
