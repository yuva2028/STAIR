import React from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Database,
  FlaskConical,
  GitCompare,
  Info,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveView,
  HealthResponse,
  SearchHistoryItem,
} from '../types/stair';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onNewSearch: () => void;
  history: SearchHistoryItem[];
  onSelectHistory: (item: SearchHistoryItem) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  health: HealthResponse | null;
  isOnline: boolean;
  isCheckingHealth: boolean;
  onRefreshHealth: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(isoString).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  onNewSearch,
  history,
  onSelectHistory,
  onDeleteHistoryItem,
  onClearHistory,
  health,
  isOnline,
  isCheckingHealth,
  onRefreshHealth,
  isOpenMobile,
  onCloseMobile,
}) => {
  const sectionCount = health?.sections ?? 777;
  const chunkCount = health?.semantic_chunks;

  const sidebarBody = (
    <aside
      aria-label="STAIR V4 navigation and corpus status"
      className="flex h-full w-[280px] flex-col border-r border-border bg-sidebar text-ink"
    >
      {/* Branding */}
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-surface shadow-sm">
            <BookOpen className="h-[18px] w-[18px] text-accent" strokeWidth={2} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif text-lg font-bold tracking-tight text-ink">
                STAIR
              </span>
              <span className="rounded border border-border-strong bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                V4
              </span>
            </div>
            <p className="text-[11px] font-medium text-ink-muted">
              Structure-Aware Retrieval
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-ink-muted hover:bg-surface hover:text-ink lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Action & Views */}
      <div className="space-y-2 border-b border-border px-4 py-4">
        <button
          type="button"
          onClick={() => {
            onNewSearch();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3.5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-sidebar"
        >
          <Plus className="h-4 w-4" />
          New Search
        </button>

        <nav className="grid grid-cols-2 gap-1.5 pt-1" aria-label="Workspace views">
          <button
            type="button"
            onClick={() => {
              onSelectView('search');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
              activeView === 'search'
                ? 'bg-surface text-ink shadow-sm ring-1 ring-border'
                : 'text-ink-secondary hover:bg-surface/60 hover:text-ink'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('compare');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
              activeView === 'compare'
                ? 'bg-surface text-ink shadow-sm ring-1 ring-border'
                : 'text-ink-secondary hover:bg-surface/60 hover:text-ink'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Compare
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('evaluation');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
              activeView === 'evaluation'
                ? 'bg-surface text-ink shadow-sm ring-1 ring-border'
                : 'text-ink-secondary hover:bg-surface/60 hover:text-ink'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Evaluation
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('about');
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
              activeView === 'about'
                ? 'bg-surface text-ink shadow-sm ring-1 ring-border'
                : 'text-ink-secondary hover:bg-surface/60 hover:text-ink'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
            About STAIR
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectView('rag_lab');
              onCloseMobile();
            }}
            className={`col-span-2 flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
              activeView === 'rag_lab'
                ? 'bg-surface text-accent shadow-sm ring-1 ring-accent-border'
                : 'text-ink-secondary hover:bg-surface/60 hover:text-ink'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            RAG Comparison Lab
          </button>
        </nav>
      </div>

      {/* Search History */}
      <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Clock className="h-3.5 w-3.5" />
            <span>Search History</span>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface hover:text-red-700"
            >
              Clear
            </button>
          )}
        </div>

        <div className="thin-scrollbar flex-1 space-y-1.5 overflow-y-auto pr-1">
          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-strong bg-surface/50 px-3 py-5 text-center">
              <p className="text-xs font-medium text-ink-secondary">
                No recent queries
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                Executed searches appear here for quick one-click replay.
              </p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="group relative flex items-start gap-1 rounded-lg border border-transparent bg-surface/65 p-2.5 transition-all hover:border-border hover:bg-surface"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectHistory(item);
                    onCloseMobile();
                  }}
                  className="min-w-0 flex-1 text-left focus:outline-none"
                >
                  <p className="line-clamp-2 text-xs font-medium leading-snug text-ink group-hover:text-accent">
                    {item.query}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-ink-muted">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        item.mode === 'Hybrid'
                          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          : 'bg-accent-soft text-accent ring-1 ring-accent-border'
                      }`}
                    >
                      {item.mode}
                    </span>
                    <span>top {item.top_k}</span>
                    <span>·</span>
                    <span>{item.total_results} hits</span>
                    <span>·</span>
                    <span>{formatRelativeTime(item.timestamp)}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteHistoryItem(item.id);
                  }}
                  aria-label={`Remove "${item.query}" from history`}
                  className="shrink-0 rounded p-1 text-ink-muted opacity-0 transition-opacity hover:bg-canvas hover:text-red-700 group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Dataset & Backend Telemetry */}
      <div className="border-t border-border bg-surface/60 px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isCheckingHealth
                  ? 'animate-pulse-subtle bg-amber-500'
                  : isOnline
                    ? 'bg-emerald-600'
                    : 'bg-red-600'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-ink">
              {isCheckingHealth
                ? 'Checking API...'
                : isOnline
                  ? 'Backend Online'
                  : 'Backend Offline'}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={isCheckingHealth}
            aria-label="Refresh backend status"
            className="rounded p-1 text-ink-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        <div className="space-y-1.5 rounded-lg border border-border bg-surface p-2.5 text-xs">
          <div className="flex items-center justify-between text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-ink-muted" />
              Dataset
            </span>
            <span className="font-mono font-semibold text-ink">
              {sectionCount.toLocaleString()} sections
            </span>
          </div>
          <div className="flex items-center justify-between text-ink-secondary">
            <span>Semantic chunks</span>
            <span className="font-mono font-medium text-ink">
              {chunkCount !== undefined ? chunkCount.toLocaleString() : '—'}
            </span>
          </div>
          {health?.embedding_model && (
            <div className="border-t border-border pt-1.5 font-mono text-[10px] text-ink-muted truncate" title={health.embedding_model}>
              {health.embedding_model}
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block lg:h-screen lg:sticky lg:top-0">
        {sidebarBody}
      </div>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};
