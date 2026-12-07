import React from 'react';
import { Loader2, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { RetrievalMode } from '../types/stair';

interface SearchBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  mode: RetrievalMode;
  onModeChange: (mode: RetrievalMode) => void;
  topK: number;
  onTopKChange: (topK: number) => void;
  onSubmit: () => void;
  isLoading: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

const TOP_K_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  onQueryChange,
  mode,
  onModeChange,
  topK,
  onTopKChange,
  onSubmit,
  isLoading,
  inputRef,
}) => {
  const trimmedLength = query.trim().length;
  const showMinLengthHint = trimmedLength > 0 && trimmedLength < 2;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoading && trimmedLength >= 2) {
      onSubmit();
    }
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="rounded-2xl border border-border bg-surface p-3 shadow-[0_2px_12px_-4px_rgba(20,23,26,0.06)] transition-shadow focus-within:border-accent/40 focus-within:shadow-[0_4px_20px_-6px_rgba(30,58,138,0.12)] sm:p-4"
    >
      {/* Query input row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Ask a technical question across 777 deep learning sections..."
            aria-label="Natural language search query"
            maxLength={1000}
            className="w-full rounded-xl border border-border bg-canvas/60 py-3.5 pl-11 pr-10 text-base text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/15"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted transition-colors hover:bg-border/60 hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading || trimmedLength < 2}
          className="inline-flex h-[50px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-ink-muted/40"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Retrieving...</span>
            </>
          ) : (
            <>
              <Search className="h-4 w-4" />
              <span>Search</span>
            </>
          )}
        </button>
      </div>

      {/* Controls row: Mode & Top-K */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" />
            Retrieval Mode
          </span>

          <div
            role="radiogroup"
            aria-label="Retrieval mode"
            className="inline-flex rounded-lg border border-border bg-canvas p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'BM25'}
              onClick={() => onModeChange('BM25')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'BM25'
                  ? 'bg-surface text-accent shadow-sm ring-1 ring-border'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              BM25
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'Hybrid'}
              onClick={() => onModeChange('Hybrid')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'Hybrid'
                  ? 'bg-surface text-amber-800 shadow-sm ring-1 ring-border'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Hybrid
            </button>
          </div>

          <span className="hidden text-[11px] text-ink-muted md:inline">
            {mode === 'BM25'
              ? 'Default lexical ranking over structured section text'
              : 'Reciprocal Rank Fusion (0.90 BM25 + 0.10 Semantic)'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="top-k-select"
            className="text-xs font-medium text-ink-secondary"
          >
            Top results
          </label>
          <select
            id="top-k-select"
            value={topK}
            onChange={(e) => onTopKChange(Number(e.target.value))}
            className="rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
          >
            {TOP_K_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k} {k === 1 ? 'section' : 'sections'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showMinLengthHint && (
        <p className="mt-2 text-xs text-amber-700" role="status">
          Enter at least 2 characters to run a retrieval query.
        </p>
      )}
    </form>
  );
};
