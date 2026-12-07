import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Cpu,
  Database,
  FileJson,
  GitMerge,
  HelpCircle,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { ApiError, fetchEvaluation } from '../services/api';
import type {
  EvaluationMethodResult,
  EvaluationMetrics,
  EvaluationResponse,
} from '../types/stair';

interface MetricSpec {
  key: keyof EvaluationMetrics;
  label: string;
  shortLabel: string;
}

const METRIC_SPECS: MetricSpec[] = [
  { key: 'recall_at_1', label: 'Recall@1', shortLabel: 'R@1' },
  { key: 'recall_at_3', label: 'Recall@3', shortLabel: 'R@3' },
  { key: 'recall_at_5', label: 'Recall@5', shortLabel: 'R@5' },
  { key: 'recall_at_10', label: 'Recall@10', shortLabel: 'R@10' },
  { key: 'mrr', label: 'Mean Reciprocal Rank (MRR)', shortLabel: 'MRR' },
];

const METHOD_BAR_COLORS: Record<EvaluationMethodResult['id'], string> = {
  bm25: 'bg-accent',
  semantic: 'bg-teal-600',
  hybrid: 'bg-amber-600',
};

const METHOD_BADGE_STYLES: Record<EvaluationMethodResult['id'], string> = {
  bm25: 'bg-accent-soft text-accent ring-1 ring-accent-border',
  semantic: 'bg-teal-50 text-teal-800 ring-1 ring-teal-200',
  hybrid: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
};

function formatPercent(value: number | null): string {
  if (value === null) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

function formatDecimal(value: number | null): string {
  if (value === null) return '—';
  return value.toFixed(4);
}

export const EvaluationPanel: React.FC = () => {
  const [data, setData] = useState<EvaluationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvaluation = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchEvaluation(signal);
      setData(res);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to load evaluation benchmarks from the backend.');
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadEvaluation(controller.signal);
    return () => controller.abort();
  }, [loadEvaluation]);

  // Determine the highest value per metric across available methods
  const bestPerMetric: Partial<Record<keyof EvaluationMetrics, number>> = {};
  if (data) {
    for (const spec of METRIC_SPECS) {
      const values = data.methods
        .filter((m) => m.available)
        .map((m) => m.metrics[spec.key])
        .filter((v): v is number => v !== null);
      if (values.length > 0) {
        bestPerMetric[spec.key] = Math.max(...values);
      }
    }
  }

  const isBest = (
    method: EvaluationMethodResult,
    key: keyof EvaluationMetrics
  ): boolean => {
    const val = method.metrics[key];
    const best = bestPerMetric[key];
    if (val === null || best === undefined) return false;
    return Math.abs(val - best) < 1e-9;
  };

  return (
    <section className="animate-fade-up space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-accent">
            Quantitative Benchmarks
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Evaluation Dashboard
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Live evaluation metrics loaded directly from STAIR V4&apos;s saved
            benchmark files comparing lexical BM25, dense semantic embeddings,
            and Reciprocal Rank Fusion (Hybrid).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadEvaluation()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary shadow-sm transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-4 animate-pulse" aria-label="Loading evaluation data">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl border border-border bg-surface p-4"
              >
                <div className="h-3 w-24 rounded bg-sidebar" />
                <div className="mt-3 h-6 w-16 rounded bg-sidebar" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-64 rounded-xl border border-border bg-surface p-5"
              >
                <div className="h-5 w-36 rounded bg-sidebar" />
                <div className="mt-4 space-y-3">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <div key={r} className="h-4 w-full rounded bg-sidebar" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-5 text-red-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
            <div>
              <p className="text-sm font-semibold">
                Could Not Load Evaluation Results
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-red-800">
                {error}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadEvaluation()}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100 sm:self-center"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Main Evaluation Content */}
      {!isLoading && !error && data && (
        <>
          {/* Dataset & RRF Configuration Summary */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Database className="h-3.5 w-3.5" />
                Evaluation Test Set
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-ink">
                {data.dataset.test_questions !== null
                  ? `${data.dataset.test_questions} queries`
                  : '—'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                {data.dataset.validation_questions !== null
                  ? `${data.dataset.validation_questions} validation · `
                  : ''}
                {data.dataset.sections.toLocaleString()} sections
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <GitMerge className="h-3.5 w-3.5" />
                RRF Fusion Weights
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold text-ink">
                {data.config.bm25_weight.toFixed(2)}{' '}
                <span className="text-xs font-normal text-ink-muted">BM25</span>{' '}
                /{' '}
                {data.config.semantic_weight.toFixed(2)}{' '}
                <span className="text-xs font-normal text-ink-muted">Sem</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                RRF constant k = {data.config.rrf_constant}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Cpu className="h-3.5 w-3.5" />
                Dense Encoder
              </div>
              <p
                className="mt-1.5 truncate font-mono text-sm font-semibold text-ink"
                title={data.config.embedding_model ?? ''}
              >
                {data.config.embedding_model?.split('/').pop() ?? '—'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted">
                {data.config.embedding_dimensions ?? '—'} dims ·{' '}
                {data.dataset.semantic_chunks.toLocaleString()} chunks
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="text-xs font-medium text-ink-muted">
                Recommended Default
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-accent">
                {data.config.recommended_default}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Highest Recall@1 &amp; MRR baseline
              </p>
            </div>
          </div>

          {/* Method Metric Cards */}
          <div className="grid gap-4 lg:grid-cols-3">
            {data.methods.map((method) => (
              <div
                key={method.id}
                className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-[0_1px_4px_rgba(20,23,26,0.03)]"
              >
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3.5">
                  <div>
                    <span
                      className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${METHOD_BADGE_STYLES[method.id]}`}
                    >
                      {method.id}
                    </span>
                    <h2 className="mt-2 font-serif text-lg font-semibold text-ink">
                      {method.label}
                    </h2>
                  </div>
                  {method.num_questions !== null && (
                    <span className="shrink-0 rounded-md border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-ink-secondary">
                      n = {method.num_questions}
                    </span>
                  )}
                </div>

                {!method.available ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {method.error || 'Evaluation file unavailable.'}
                  </div>
                ) : (
                  <dl className="mt-4 flex-1 space-y-2.5">
                    {METRIC_SPECS.map((spec) => {
                      const val = method.metrics[spec.key];
                      const winner = isBest(method, spec.key);
                      return (
                        <div
                          key={spec.key}
                          className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                            winner
                              ? 'bg-accent-soft/75 ring-1 ring-accent-border'
                              : 'bg-canvas/55'
                          }`}
                        >
                          <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                            <span>{spec.shortLabel}</span>
                            {winner && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-accent px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                                <Award className="h-2.5 w-2.5" />
                                Best
                              </span>
                            )}
                          </dt>
                          <dd className="font-mono text-xs text-ink">
                            <strong className="font-semibold">
                              {formatPercent(val)}
                            </strong>
                            <span className="ml-1.5 text-[10px] text-ink-muted">
                              ({formatDecimal(val)})
                            </span>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 font-mono text-[11px] text-ink-muted">
                  <span className="flex items-center gap-1 truncate">
                    <FileJson className="h-3 w-3 shrink-0" />
                    {method.source_file}
                  </span>
                  {method.weights && (
                    <span className="shrink-0">
                      {method.weights.bm25_weight.toFixed(2)}/{method.weights.semantic_weight.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Horizontal Comparison Charts */}
          <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-accent" />
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Side-by-Side Metric Comparison
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {data.methods.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-sm ${METHOD_BAR_COLORS[m.id]}`}
                    />
                    <span className="font-medium text-ink-secondary">
                      {m.label}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 space-y-6">
              {METRIC_SPECS.map((spec) => (
                <div key={spec.key} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">{spec.label}</span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      Best:{' '}
                      {bestPerMetric[spec.key] !== undefined
                        ? formatPercent(bestPerMetric[spec.key] ?? null)
                        : '—'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {data.methods.map((method) => {
                      const val = method.metrics[spec.key];
                      const pct = val !== null ? Math.min(Math.max(val * 100, 0), 100) : 0;
                      const winner = isBest(method, spec.key);

                      return (
                        <div
                          key={`${spec.key}-${method.id}`}
                          className="grid grid-cols-[96px_1fr_64px] items-center gap-3 sm:grid-cols-[180px_1fr_72px]"
                        >
                          <span className="truncate text-xs text-ink-secondary">
                            {method.label}
                          </span>

                          <div
                            className="h-3 overflow-hidden rounded-full bg-canvas ring-1 ring-border"
                            role="progressbar"
                            aria-label={`${method.label} ${spec.label}`}
                            aria-valuenow={Math.round(pct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${METHOD_BAR_COLORS[method.id]} ${
                                winner ? 'opacity-100' : 'opacity-75'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="text-right font-mono text-xs">
                            <span
                              className={
                                winner
                                  ? 'font-bold text-ink'
                                  : 'font-medium text-ink-secondary'
                              }
                            >
                              {formatPercent(val)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Metric Definitions */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                <HelpCircle className="h-3.5 w-3.5" />
                <span>What is Recall@K?</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                <strong>Recall@K</strong> measures the proportion of test
                queries for which the ground-truth textbook section appears
                anywhere within the top <em>K</em> retrieved results (e.g.,
                Recall@10 checks whether the target section is surfaced in the
                top 10).
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                <HelpCircle className="h-3.5 w-3.5" />
                <span>What is MRR?</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                <strong>Mean Reciprocal Rank (MRR)</strong> averages{' '}
                <code className="rounded bg-canvas px-1 py-0.5 font-mono text-xs text-ink">
                  1 / rank
                </code>{' '}
                of the target section across all queries. Placing the correct
                section at rank #1 scores 1.00, rank #2 scores 0.50, rewarding
                top-ranked precision.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
