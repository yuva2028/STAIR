import React from 'react';
import { ArrowUpRight, BookOpenCheck, Layers, ShieldCheck } from 'lucide-react';

interface EmptyStateProps {
  onSelectSampleQuery: (query: string) => void;
  sectionsCount: number;
}

const SAMPLE_QUERIES = [
  'How do convolutional neural networks process multiple input channels?',
  'How does scaled dot-product attention work in Transformers?',
  'Why does batch normalization stabilize deep neural network training?',
  'How does Adam optimization combine momentum and RMSProp?',
];

export const EmptyState: React.FC<EmptyStateProps> = ({
  onSelectSampleQuery,
  sectionsCount,
}) => {
  return (
    <div className="mt-8 space-y-6">
      {/* Sample research queries */}
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Example Research Queries
          </h2>
          <span className="font-mono text-[11px] text-ink-muted">
            Click to query live backend
          </span>
        </div>

        <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => onSelectSampleQuery(sample)}
              className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-canvas/55 p-3.5 text-left transition-all hover:border-accent/40 hover:bg-accent-soft/45 focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <span className="text-sm font-medium leading-snug text-ink-secondary group-hover:text-ink">
                {sample}
              </span>
              <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
            </button>
          ))}
        </div>
      </div>

      {/* Three concise architectural pillars */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Layers className="h-4 w-4" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-ink">
            Structure-Aware Index
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Searches across {sectionsCount.toLocaleString()} indexed D2L
            sections preserving chapter, parent section, and full hierarchy.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-ink">
            Direct PDF Anchoring
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Every matched passage links directly to its exact page range in
            the original source PDF for primary-source verification.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-ink">
            Zero Generative Hallucination
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Pure section retrieval with transparent BM25 and optional Hybrid
            RRF rankings—no synthesized or invented answers.
          </p>
        </div>
      </div>
    </div>
  );
};
