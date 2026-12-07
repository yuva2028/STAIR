import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cpu,
  Database,
  GitMerge,
  ShieldAlert,
} from 'lucide-react';
import type { ConfigResponse, HealthResponse } from '../types/stair';

interface AboutPanelProps {
  config: ConfigResponse | null;
  health: HealthResponse | null;
  isOnline: boolean;
  onBackToSearch: () => void;
}

export const AboutPanel: React.FC<AboutPanelProps> = ({
  config,
  health,
  isOnline,
  onBackToSearch,
}) => {
  const sections = health?.sections ?? config?.sections ?? 777;
  const chunks = health?.semantic_chunks ?? 2303;
  const model =
    health?.embedding_model ??
    config?.embedding_model ??
    'sentence-transformers/all-MiniLM-L6-v2';
  const dimensions = health?.embedding_dimensions ?? 384;

  return (
    <section className="animate-fade-up space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToSearch}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Search
        </button>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium ${
            isOnline
              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
              : 'bg-red-50 text-red-800 ring-1 ring-red-200'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isOnline ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          />
          {isOnline ? 'Connected to FastAPI' : 'Backend Offline'}
        </span>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
          <BookOpen className="h-4 w-4" />
          <span>System Architecture</span>
        </div>

        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-ink">
          About STAIR V4
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-secondary">
          <strong className="font-semibold text-ink">
            STAIR V4 (Structure-Aware Intelligent Retrieval)
          </strong>{' '}
          is a precision academic document-retrieval system built over the{' '}
          <em>Dive into Deep Learning (D2L)</em> textbook corpus. Instead of
          flattening documents into contextless snippets, STAIR indexes full
          document structure—chapters, parent sections, hierarchical paths, and
          exact PDF page spans.
        </p>

        {/* System Metrics Grid */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-canvas/60 p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <Database className="h-3.5 w-3.5" />
              Indexed Sections
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-ink">
              {sections.toLocaleString()}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-canvas/60 p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <GitMerge className="h-3.5 w-3.5" />
              Semantic Chunks
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-ink">
              {chunks.toLocaleString()}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-canvas/60 p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <Cpu className="h-3.5 w-3.5" />
              Vector Dimensions
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-ink">
              {dimensions}d
            </p>
          </div>

          <div className="rounded-xl border border-border bg-canvas/60 p-4">
            <div className="text-xs font-medium text-ink-muted">
              Default Mode
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-accent">
              {config?.default_mode ?? 'BM25'}
            </p>
          </div>
        </div>

        {/* Retrieval Modes */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink">
                BM25 Mode (Default)
              </h2>
              <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
                Lexical
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Tokenizes section titles, parent titles, chapter headers,
              hierarchy paths, and full section text using BM25Okapi for fast,
              exact terminology matching across mathematical and architectural
              concepts.
            </p>
          </div>

          <div className="rounded-xl border border-border p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Hybrid Mode
              </h2>
              <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                RRF Fusion
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Combines BM25 lexical ranks with dense semantic similarity from{' '}
              <code className="rounded bg-canvas px-1 py-0.5 font-mono text-xs text-ink">
                {model}
              </code>{' '}
              via Reciprocal Rank Fusion (0.90 BM25 + 0.10 Semantic). The
              embedding model loads on demand on the first Hybrid query.
            </p>
          </div>
        </div>

        {/* Retrieval-only disclaimer */}
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-canvas p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="text-sm leading-relaxed text-ink-secondary">
            <strong className="font-semibold text-ink">
              Retrieval-Only Guarantee:
            </strong>{' '}
            STAIR V4 does not generate synthetic answers or summaries. Every
            result card displays verbatim passages extracted from the indexed
            corpus alongside direct links to the source PDF page.
          </div>
        </div>
      </div>
    </section>
  );
};
