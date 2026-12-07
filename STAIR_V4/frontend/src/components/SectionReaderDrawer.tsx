import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Hash,
  Layers,
  RotateCcw,
  X,
} from 'lucide-react';
import { ApiError, fetchSectionDetail } from '../services/api';
import type { SectionDetailResponse } from '../types/stair';
import { highlightPassage } from '../utils/highlight';

interface SectionReaderDrawerProps {
  sectionId: string | null;
  highlightQuery?: string;
  onClose: () => void;
}

export const SectionReaderDrawer: React.FC<SectionReaderDrawerProps> = ({
  sectionId,
  highlightQuery = '',
  onClose,
}) => {
  const [section, setSection] = useState<SectionDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const loadSection = useCallback(
    async (targetId: string, signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await fetchSectionDetail(targetId, signal);
        setSection(data);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Unable to load full section details.');
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!sectionId) {
      setSection(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    void loadSection(sectionId, controller.signal);

    return () => {
      controller.abort();
    };
  }, [sectionId, loadSection]);

  // Escape key closes drawer & lock background scroll while open
  useEffect(() => {
    if (!sectionId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sectionId, onClose]);

  if (!sectionId) {
    return null;
  }

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(sectionId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = sectionId;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const pageLabel = section
    ? section.end_page > section.page
      ? `pp. ${section.page}–${section.end_page}`
      : `p. ${section.page}`
    : null;

  const paragraphs = section?.text
    ? section.text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="section-reader-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/35 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-canvas/80 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
              <BookOpen className="h-3.5 w-3.5" />
              Full Section Reader
            </span>

            <div className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs text-ink-secondary">
              <Hash className="h-3 w-3 text-ink-muted" />
              <span>{sectionId}</span>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label={`Copy section ID ${sectionId}`}
                className="ml-1 rounded p-0.5 text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
              >
                {copiedId ? (
                  <Check className="h-3 w-3 text-emerald-700" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>

            {pageLabel && (
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs text-ink-secondary">
                <FileText className="h-3 w-3 text-ink-muted" />
                PDF {pageLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {section && (
              <a
                href={section.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
              >
                <span>Open Original PDF</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close section reader"
              className="rounded-lg border border-border bg-surface p-1.5 text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="thin-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          {isLoading && (
            <div className="space-y-4 animate-pulse" aria-label="Loading section content">
              <div className="h-3.5 w-1/2 rounded bg-sidebar" />
              <div className="h-8 w-3/4 rounded bg-sidebar" />
              <div className="mt-6 space-y-2.5 pt-4 border-t border-border">
                <div className="h-3.5 w-full rounded bg-sidebar" />
                <div className="h-3.5 w-11/12 rounded bg-sidebar" />
                <div className="h-3.5 w-full rounded bg-sidebar" />
                <div className="h-3.5 w-5/6 rounded bg-sidebar" />
                <div className="h-3.5 w-full rounded bg-sidebar" />
                <div className="h-3.5 w-2/3 rounded bg-sidebar" />
              </div>
            </div>
          )}

          {!isLoading && error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/90 p-5 text-red-900"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold">
                    Unable to Load Section
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">
                    {error}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadSection(sectionId)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              </div>
            </div>
          )}

          {!isLoading && !error && section && (
            <article className="animate-fade-up">
              {/* Chapter, Parent & Breadcrumbs */}
              <div className="space-y-2 border-b border-border pb-5">
                {(section.chapter_title || section.parent_title) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                    {section.chapter_title && (
                      <span className="inline-flex items-center gap-1.5">
                        <BookMarked className="h-3.5 w-3.5 text-ink-muted" />
                        <span className="text-ink-muted">Chapter:</span>
                        <span className="font-medium text-ink">
                          {section.chapter_title}
                        </span>
                      </span>
                    )}
                    {section.parent_title && (
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-ink-muted" />
                        <span className="text-ink-muted">Parent:</span>
                        <span className="font-medium text-ink">
                          {section.parent_title}
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {section.hierarchy_path.length > 0 && (
                  <nav
                    aria-label="Section hierarchy breadcrumbs"
                    className="flex flex-wrap items-center gap-1 text-xs text-ink-muted"
                  >
                    {section.hierarchy_path.map((node, idx) => (
                      <React.Fragment key={`${node}-${idx}`}>
                        {idx > 0 && (
                          <ChevronRight className="h-3 w-3 shrink-0 text-border-strong" />
                        )}
                        <span
                          className={
                            idx === section.hierarchy_path.length - 1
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

                <h2
                  id="section-reader-title"
                  className="pt-1 font-serif text-2xl font-bold leading-snug text-ink sm:text-[26px]"
                >
                  {section.title}
                </h2>
              </div>

              {/* Complete Section Text */}
              {paragraphs.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-border-strong bg-canvas/60 p-6 text-center">
                  <p className="text-sm font-medium text-ink-secondary">
                    No body text indexed for this section.
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Use “Open Original PDF” above to view pages {section.page}–
                    {section.end_page} directly.
                  </p>
                </div>
              ) : (
                <div className="mt-6 max-w-[68ch] space-y-4 text-[15px] leading-[1.75] text-ink-secondary">
                  {paragraphs.map((paragraph, idx) => (
                    <p key={idx} className="whitespace-pre-line">
                      {highlightQuery
                        ? highlightPassage(paragraph, highlightQuery)
                        : paragraph}
                    </p>
                  ))}
                </div>
              )}
            </article>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border bg-canvas/70 px-5 py-3 text-xs text-ink-muted sm:px-6">
          <span>
            {section
              ? `Pages ${section.page}–${section.end_page} · Verbatim corpus text`
              : 'Press Esc to close'}
          </span>
          <span className="hidden font-mono text-[11px] sm:inline">
            Esc to close
          </span>
        </div>
      </div>
    </div>
  );
};
