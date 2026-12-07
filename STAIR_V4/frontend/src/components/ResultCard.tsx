import React, { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Hash,
  Layers,
} from 'lucide-react';
import type { RetrievalMode, SearchResult } from '../types/stair';
import { highlightPassage } from '../utils/highlight';

interface ResultCardProps {
  result: SearchResult;
  query: string;
  mode: RetrievalMode;
  index: number;
  onOpenSection: (sectionId: string, highlightQuery?: string) => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  result,
  query,
  mode,
  index,
  onOpenSection,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(result.section_id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = result.section_id;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const pageLabel =
    result.end_page && result.end_page > result.page
      ? `pp. ${result.page}–${result.end_page}`
      : `p. ${result.page}`;

  const hierarchyNodes =
    result.hierarchy && result.hierarchy.length > 0
      ? result.hierarchy
      : [result.chapter, result.parent_title, result.title].filter(
          (item): item is string => Boolean(item)
        );

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
      className="animate-fade-up rounded-xl border border-border bg-surface p-5 opacity-0 shadow-[0_1px_4px_rgba(20,23,26,0.03)] transition-colors hover:border-border-strong sm:p-6"
    >
      {/* Top bar: Rank, Section ID, Page badge & Open PDF */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center justify-center rounded-md bg-accent px-2.5 py-1 font-mono text-xs font-semibold text-white">
            #{result.rank}
          </span>

          <div className="inline-flex items-center gap-1 rounded-md border border-border bg-canvas px-2.5 py-1 font-mono text-xs text-ink-secondary">
            <Hash className="h-3 w-3 text-ink-muted" />
            <span>{result.section_id}</span>
            <button
              type="button"
              onClick={handleCopyId}
              aria-label={`Copy section ID ${result.section_id}`}
              title="Copy section ID"
              className="ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-700" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>

          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-canvas px-2.5 py-1 font-mono text-xs font-medium text-ink-secondary">
            <FileText className="h-3 w-3 text-ink-muted" />
            PDF {pageLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSection(result.section_id, query)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <BookOpen className="h-3.5 w-3.5 text-accent" />
            <span>Read Section</span>
          </button>

          <a
            href={result.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-semibold text-accent shadow-sm transition-colors hover:border-accent/40 hover:bg-accent-soft focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <span>Open PDF (p. {result.page})</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Chapter, Parent Section & Structural Hierarchy */}
      <div className="mt-4 space-y-1.5">
        {(result.chapter || result.parent_title) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
            {result.chapter && (
              <span className="inline-flex items-center gap-1.5">
                <BookMarked className="h-3.5 w-3.5 text-ink-muted" />
                <span className="font-medium text-ink-muted">Chapter:</span>
                <span className="font-medium text-ink-secondary">
                  {result.chapter}
                </span>
              </span>
            )}
            {result.parent_title && (
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-ink-muted" />
                <span className="font-medium text-ink-muted">Parent:</span>
                <span className="font-medium text-ink-secondary">
                  {result.parent_title}
                </span>
              </span>
            )}
          </div>
        )}

        {hierarchyNodes.length > 1 && (
          <nav
            aria-label="Section hierarchy"
            className="flex flex-wrap items-center gap-1 text-[11px] text-ink-muted"
          >
            {hierarchyNodes.map((node, idx) => (
              <React.Fragment key={`${node}-${idx}`}>
                {idx > 0 && (
                  <ChevronRight className="h-3 w-3 shrink-0 text-border-strong" />
                )}
                <span
                  className={
                    idx === hierarchyNodes.length - 1
                      ? 'font-medium text-ink-secondary'
                      : ''
                  }
                >
                  {node}
                </span>
              </React.Fragment>
            ))}
          </nav>
        )}
      </div>

      {/* Section Title */}
      <h2 className="mt-2 font-serif text-xl font-semibold leading-snug text-ink">
        {result.title}
      </h2>

      {/* Matched Passage */}
      <div className="mt-3.5 rounded-r-lg border-l-2 border-accent/45 bg-canvas/75 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Matched Passage
        </p>
        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
          {highlightPassage(result.matched_passage, query)}
        </p>
      </div>

      {/* Retrieval Rank Telemetry */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
            BM25 Rank
            <strong className="font-semibold">#{result.bm25_rank}</strong>
          </span>

          {result.semantic_rank !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
              Semantic Rank
              <strong className="font-semibold">#{result.semantic_rank}</strong>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-canvas px-2.5 py-1 text-[11px] text-ink-muted">
              Semantic Rank: — ({mode} mode)
            </span>
          )}
        </div>

        <span className="font-mono text-[11px] text-ink-muted">
          Pages {result.page}–{result.end_page}
        </span>
      </div>
    </article>
  );
};
