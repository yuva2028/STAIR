import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Menu,
  RefreshCw,
  RotateCcw,
  SearchX,
} from 'lucide-react';
import { AboutPanel } from './components/AboutPanel';
import { CompareView } from './components/CompareView';
import { EmptyState } from './components/EmptyState';
import { EvaluationPanel } from './components/EvaluationPanel';
import { RagComparisonLab } from './components/RagComparisonLab';
import { ResultCard } from './components/ResultCard';
import { ResultsSkeleton } from './components/ResultsSkeleton';
import { SearchBar } from './components/SearchBar';
import { SectionReaderDrawer } from './components/SectionReaderDrawer';
import { Sidebar } from './components/Sidebar';
import {
  API_BASE_URL,
  ApiError,
  type ApiErrorKind,
  executeSearch,
  fetchConfig,
  fetchHealth,
} from './services/api';
import type {
  ActiveView,
  ConfigResponse,
  HealthResponse,
  RetrievalMode,
  SearchHistoryItem,
  SearchResponse,
} from './types/stair';

interface SearchErrorState {
  kind: ApiErrorKind | 'validation' | 'unknown';
  title: string;
  message: string;
  diagnostics?: string;
}

const HISTORY_STORAGE_KEY = 'stair_v4_search_history';
const MAX_HISTORY_ITEMS = 25;

function loadHistory(): SearchHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SearchHistoryItem =>
        typeof item?.id === 'string' &&
        typeof item?.query === 'string' &&
        (item?.mode === 'BM25' || item?.mode === 'Hybrid') &&
        typeof item?.top_k === 'number'
    );
  } catch {
    return [];
  }
}

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>('search');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Backend status & configuration
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [isOnline, setIsOnline] = useState(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState(true);

  // Search parameters & state (BM25 is the required default)
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<RetrievalMode>('BM25');
  const [topK, setTopK] = useState<number>(5);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<SearchErrorState | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [readerState, setReaderState] = useState<{
    sectionId: string;
    highlightQuery?: string;
  } | null>(null);

  // Persistent search history
  const [history, setHistory] = useState<SearchHistoryItem[]>(loadHistory);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const healthAbortRef = useRef<AbortController | null>(null);
  const isSearchingRef = useRef(false);

  useEffect(() => {
    isSearchingRef.current = isSearching;
  }, [isSearching]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const checkBackendHealth = useCallback(async (manual = false) => {
    healthAbortRef.current?.abort();
    const controller = new AbortController();
    healthAbortRef.current = controller;

    setIsCheckingHealth(true);
    try {
      const [healthData, configData] = await Promise.all([
        fetchHealth(controller.signal),
        fetchConfig(controller.signal).catch(() => null),
      ]);
      setHealth(healthData);
      if (configData) {
        setConfig(configData);
      }
      setIsOnline(healthData.status === 'healthy');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      // Avoid falsely marking the backend offline during a heavy first-time Hybrid model load
      if (manual || !isSearchingRef.current) {
        setIsOnline(false);
      }
    } finally {
      if (healthAbortRef.current === controller) {
        setIsCheckingHealth(false);
      }
    }
  }, []);

  useEffect(() => {
    void checkBackendHealth();
    const interval = window.setInterval(() => {
      if (!isSearchingRef.current) {
        void checkBackendHealth(false);
      }
    }, 30000);
    return () => {
      window.clearInterval(interval);
      healthAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, [checkBackendHealth]);

  const runSearch = useCallback(
    async (
      targetQuery: string,
      targetMode: RetrievalMode,
      targetTopK: number
    ) => {
      const trimmed = targetQuery.trim();
      if (trimmed.length < 2) {
        setSearchError({
          kind: 'validation',
          title: 'Invalid Query',
          message: 'Please enter a query with at least 2 characters.',
        });
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setActiveView('search');
      setIsSearching(true);
      setSearchError(null);

      const startedAt = performance.now();

      try {
        const data = await executeSearch(
          {
            query: trimmed,
            mode: targetMode,
            top_k: targetTopK,
          },
          controller.signal
        );

        const elapsed = Math.round(performance.now() - startedAt);
        setResponse(data);
        setLatencyMs(elapsed);
        setIsOnline(true);

        const entry: SearchHistoryItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          query: data.query,
          mode: data.mode,
          top_k: targetTopK,
          total_results: data.total_results,
          timestamp: new Date().toISOString(),
        };

        setHistory((prev) => {
          const filtered = prev.filter(
            (item) =>
              !(
                item.query.toLowerCase() === entry.query.toLowerCase() &&
                item.mode === entry.mode &&
                item.top_k === entry.top_k
              )
          );
          return [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError) {
          if (err.kind === 'timeout') {
            setSearchError({
              kind: 'timeout',
              title: 'Search Request Timed Out',
              message: err.message,
              diagnostics: err.diagnostics,
            });
          } else if (err.kind === 'http') {
            setSearchError({
              kind: 'http',
              title: err.status
                ? `Backend HTTP Error (${err.status})`
                : 'Backend HTTP Error',
              message: err.message,
              diagnostics: err.diagnostics,
            });
          } else {
            setSearchError({
              kind: 'network',
              title: 'Search Network Error',
              message: err.message,
              diagnostics: err.diagnostics,
            });
          }
        } else {
          setSearchError({
            kind: 'unknown',
            title: 'Retrieval Error',
            message: 'An unexpected error occurred while searching.',
            diagnostics:
              err instanceof Error ? `${err.name}: ${err.message}` : String(err),
          });
        }
      } finally {
        if (searchAbortRef.current === controller) {
          setIsSearching(false);
        }
      }
    },
    []
  );

  const handleSearchSubmit = () => {
    void runSearch(query, mode, topK);
  };

  const handleNewSearch = () => {
    searchAbortRef.current?.abort();
    setIsSearching(false);
    setActiveView('search');
    setQuery('');
    setResponse(null);
    setSearchError(null);
    setLatencyMs(null);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleSelectSampleQuery = (sampleQuery: string) => {
    setQuery(sampleQuery);
    void runSearch(sampleQuery, mode, topK);
  };

  const handleSelectHistoryItem = (item: SearchHistoryItem) => {
    setQuery(item.query);
    setMode(item.mode);
    setTopK(item.top_k);
    void runSearch(item.query, item.mode, item.top_k);
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  const handleOpenSection = useCallback(
    (sectionId: string, highlightQuery?: string) => {
      setReaderState({ sectionId, highlightQuery });
    },
    []
  );

  const totalSections = health?.sections ?? config?.sections ?? 777;
  const totalChunks = health?.semantic_chunks;
  const containerMaxWidth =
    activeView === 'rag_lab'
      ? 'max-w-7xl'
      : activeView === 'compare' || activeView === 'evaluation'
        ? 'max-w-6xl'
        : 'max-w-4xl';

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        onNewSearch={handleNewSearch}
        history={history}
        onSelectHistory={handleSelectHistoryItem}
        onDeleteHistoryItem={handleDeleteHistoryItem}
        onClearHistory={handleClearHistory}
        health={health}
        isOnline={isOnline}
        isCheckingHealth={isCheckingHealth}
        onRefreshHealth={() => void checkBackendHealth(true)}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility & Mobile Header */}
        <header className="sticky top-0 z-30 border-b border-border bg-canvas/90 backdrop-blur-sm">
          <div
            className={`mx-auto flex ${containerMaxWidth} items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8`}
          >
            <div className="flex items-center gap-2.5 lg:hidden">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="rounded-lg border border-border bg-surface p-2 text-ink hover:bg-sidebar"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-accent" />
                <span className="font-serif text-base font-bold text-ink">
                  STAIR V4
                </span>
              </div>
            </div>

            <div className="hidden items-center gap-2 font-mono text-xs text-ink-muted lg:flex">
              <span>Corpus:</span>
              <span className="font-semibold text-ink-secondary">
                {totalSections.toLocaleString()} sections
              </span>
              {totalChunks !== undefined && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-ink-secondary">
                    {totalChunks.toLocaleString()} chunks
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  isCheckingHealth
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : isOnline
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isCheckingHealth
                      ? 'animate-pulse-subtle bg-amber-500'
                      : isOnline
                        ? 'bg-emerald-600'
                        : 'bg-red-600'
                  }`}
                />
                <span>
                  {isCheckingHealth
                    ? 'Checking API'
                    : isOnline
                      ? 'API Online'
                      : 'API Offline'}
                </span>
              </div>

              {!isOnline && !isCheckingHealth && (
                <button
                  type="button"
                  onClick={() => void checkBackendHealth(true)}
                  aria-label="Retry backend health check"
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:border-border-strong hover:text-ink"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span className="hidden sm:inline">Retry</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          className={`mx-auto w-full ${containerMaxWidth} flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10`}
        >
          {activeView === 'about' ? (
            <AboutPanel
              config={config}
              health={health}
              isOnline={isOnline}
              onBackToSearch={() => setActiveView('search')}
            />
          ) : activeView === 'compare' ? (
            <CompareView onOpenSection={handleOpenSection} />
          ) : activeView === 'rag_lab' ? (
            <RagComparisonLab onOpenSection={handleOpenSection} />
          ) : activeView === 'evaluation' ? (
            <EvaluationPanel />
          ) : (
            <div>
              {/* Hero Title & Subtitle */}
              <div className="mb-6">
                <p className="font-mono text-xs font-semibold uppercase tracking-widest text-accent">
                  Structure-Aware Intelligent Retrieval
                </p>
                <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                  Explore Knowledge with STAIR
                </h1>
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
                  Retrieve authoritative textbook sections, structural chapter
                  hierarchies, and verbatim passages across{' '}
                  {totalSections.toLocaleString()} indexed sections—anchored
                  directly to original PDF page numbers.
                </p>
              </div>

              {/* Search Input & Parameters */}
              <SearchBar
                query={query}
                onQueryChange={setQuery}
                mode={mode}
                onModeChange={setMode}
                topK={topK}
                onTopKChange={setTopK}
                onSubmit={handleSearchSubmit}
                isLoading={isSearching}
                inputRef={inputRef}
              />

              {/* Error Alert */}
              {searchError && (
                <div
                  role="alert"
                  className="mt-6 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-4 text-red-900 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                    <div>
                      <p className="text-sm font-semibold">{searchError.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-red-800">
                        {searchError.message}
                      </p>
                      {searchError.diagnostics && (
                        <p className="mt-1.5 break-all font-mono text-[11px] text-red-700">
                          Diagnostics: {searchError.diagnostics}
                        </p>
                      )}
                      {searchError.kind === 'network' && !searchError.diagnostics && (
                        <p className="mt-1.5 font-mono text-[11px] text-red-700">
                          Expected FastAPI endpoint: {API_BASE_URL}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100 sm:self-center"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Search
                  </button>
                </div>
              )}

              {/* Loading State */}
              {isSearching && (
                <div className="mt-7 space-y-4">
                  <div className="flex items-center justify-between text-xs text-ink-secondary">
                    <span className="font-medium">
                      Searching {totalSections.toLocaleString()} sections using{' '}
                      <span className="font-mono font-semibold text-ink">
                        {mode}
                      </span>
                      ...
                    </span>
                    {mode === 'Hybrid' && (
                      <span className="text-[11px] text-amber-800">
                        First Hybrid run may load all-MiniLM-L6-v2
                      </span>
                    )}
                  </div>
                  <ResultsSkeleton count={topK} />
                </div>
              )}

              {/* Search Results */}
              {!isSearching && response && (
                <section
                  aria-label="Search results"
                  className="mt-8 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-ink">
                        {response.total_results}{' '}
                        {response.total_results === 1 ? 'section' : 'sections'}{' '}
                        retrieved
                      </span>
                      <span className="text-ink-muted">for</span>
                      <span className="max-w-md truncate font-medium text-ink-secondary">
                        “{response.query}”
                      </span>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-xs text-ink-muted">
                      <span
                        className={`rounded px-2 py-0.5 font-semibold ${
                          response.mode === 'Hybrid'
                            ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                            : 'bg-accent-soft text-accent'
                        }`}
                      >
                        {response.mode}
                      </span>
                      {latencyMs !== null && <span>{latencyMs} ms</span>}
                    </div>
                  </div>

                  {response.results.length === 0 ? (
                    <div className="rounded-xl border border-border bg-surface p-8 text-center">
                      <SearchX className="mx-auto h-8 w-8 text-ink-muted" />
                      <h2 className="mt-3 font-serif text-lg font-semibold text-ink">
                        No matching sections found
                      </h2>
                      <p className="mt-1 text-sm text-ink-secondary">
                        Try rephrasing your technical query or switching between
                        BM25 and Hybrid retrieval modes.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {response.results.map((result, idx) => (
                        <ResultCard
                          key={`${result.section_id}-${result.rank}`}
                          result={result}
                          query={response.query}
                          mode={response.mode}
                          index={idx}
                          onOpenSection={handleOpenSection}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Empty Initial State */}
              {!isSearching && !response && !searchError && (
                <EmptyState
                  onSelectSampleQuery={handleSelectSampleQuery}
                  sectionsCount={totalSections}
                />
              )}
            </div>
          )}
        </main>
      </div>

      <SectionReaderDrawer
        sectionId={readerState?.sectionId ?? null}
        highlightQuery={readerState?.highlightQuery}
        onClose={() => setReaderState(null)}
      />
    </div>
  );
}

export default App;
