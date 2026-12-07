import type {
  ConfigResponse,
  DenseRetrievalResponse,
  EvaluationResponse,
  HealthResponse,
  RagGenerateResponse,
  RagStatusResponse,
  SearchRequest,
  SearchResponse,
  SectionDetailResponse,
} from '../types/stair';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000';

export const HEALTH_TIMEOUT_MS = 10_000;
export const BM25_SEARCH_TIMEOUT_MS = 30_000;
export const HYBRID_SEARCH_TIMEOUT_MS = 180_000;

export type ApiErrorKind = 'network' | 'timeout' | 'http';

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;
  diagnostics?: string;
  isNetworkError: boolean;
  isTimeout: boolean;
  isHttpError: boolean;

  constructor(
    message: string,
    options: {
      kind: ApiErrorKind;
      status?: number;
      diagnostics?: string;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.diagnostics = options.diagnostics;
    this.isNetworkError = options.kind === 'network';
    this.isTimeout = options.kind === 'timeout';
    this.isHttpError = options.kind === 'http';
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail
        .map((item: { msg?: string; loc?: (string | number)[] }) => {
          const field = item.loc?.slice(1).join('.');
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .filter(Boolean)
        .join('; ');
    }
  } catch {
    // Ignore JSON parsing failure on non-JSON error bodies
  }
  return `Request failed with HTTP status ${response.status}.`;
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function formatDiagnostics(parts: Record<string, string | number | undefined>): string {
  return Object.entries(parts)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}: ${value}`)
    .join(' | ');
}

async function requestJson<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    timeoutMs = HEALTH_TIMEOUT_MS,
    signal: callerSignal,
    headers,
    body,
    method = 'GET',
    ...rest
  } = options;

  const url = `${API_BASE_URL}${path}`;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'unknown';

  if (callerSignal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  const controller = new AbortController();
  let didTimeout = false;

  const onCallerAbort = () => {
    controller.abort();
  };

  if (callerSignal) {
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timeoutId = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const mergedHeaders: HeadersInit =
    body !== undefined
      ? {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...headers,
        }
      : {
          Accept: 'application/json',
          ...headers,
        };

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      method,
      mode: 'cors',
      body,
      headers: mergedHeaders,
      signal: controller.signal,
    });
  } catch (err) {
    if (didTimeout) {
      const seconds = Math.round(timeoutMs / 1000);
      throw new ApiError(
        `Request timed out after ${seconds} seconds. If running Hybrid search for the first time, the embedding model may still be initializing—please retry.`,
        {
          kind: 'timeout',
          diagnostics: formatDiagnostics({
            Method: method,
            URL: url,
            Origin: origin,
            Timeout: `${seconds}s`,
          }),
        }
      );
    }

    if (callerSignal?.aborted || isAbortError(err)) {
      throw err;
    }

    const cause =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);

    throw new ApiError(
      `Could not complete ${method} request to ${url}. Ensure the FastAPI server is running, CORS allows ${origin}, and no backend exception interrupted the response.`,
      {
        kind: 'network',
        diagnostics: formatDiagnostics({
          Method: method,
          URL: url,
          Origin: origin,
          Cause: cause,
        }),
      }
    );
  } finally {
    window.clearTimeout(timeoutId);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new ApiError(message, {
      kind: 'http',
      status: response.status,
      diagnostics: formatDiagnostics({
        Method: method,
        URL: url,
        Origin: origin,
        Status: response.status,
      }),
    });
  }

  try {
    return (await response.json()) as T;
  } catch (err) {
    const cause =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    throw new ApiError(
      `Invalid JSON response received from ${url} (HTTP ${response.status}).`,
      {
        kind: 'http',
        status: response.status,
        diagnostics: formatDiagnostics({
          Method: method,
          URL: url,
          Status: response.status,
          Cause: cause,
        }),
      }
    );
  }
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health', {
    method: 'GET',
    signal,
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export function fetchConfig(signal?: AbortSignal): Promise<ConfigResponse> {
  return requestJson<ConfigResponse>('/api/config', {
    method: 'GET',
    signal,
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export function executeSearch(
  payload: SearchRequest,
  signal?: AbortSignal
): Promise<SearchResponse> {
  const timeoutMs =
    payload.mode === 'Hybrid' ? HYBRID_SEARCH_TIMEOUT_MS : BM25_SEARCH_TIMEOUT_MS;

  return requestJson<SearchResponse>('/api/search', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs,
  });
}

export function fetchSectionDetail(
  sectionId: string,
  signal?: AbortSignal
): Promise<SectionDetailResponse> {
  return requestJson<SectionDetailResponse>(
    `/api/sections/${encodeURIComponent(sectionId)}`,
    {
      method: 'GET',
      signal,
      timeoutMs: HEALTH_TIMEOUT_MS,
    }
  );
}

export function fetchEvaluation(
  signal?: AbortSignal
): Promise<EvaluationResponse> {
  return requestJson<EvaluationResponse>('/api/evaluation', {
    method: 'GET',
    signal,
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export function executeDenseRagRetrieve(
  payload: { query: string; top_k: number },
  signal?: AbortSignal
): Promise<DenseRetrievalResponse> {
  return requestJson<DenseRetrievalResponse>('/api/rag/retrieve', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs: HYBRID_SEARCH_TIMEOUT_MS,
  });
}

export function fetchRagStatus(
  signal?: AbortSignal
): Promise<RagStatusResponse> {
  return requestJson<RagStatusResponse>('/api/rag/status', {
    method: 'GET',
    signal,
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export function generateRagAnswer(
  payload: {
    query: string;
    top_k: number;
    retriever: 'dense_semantic' | 'stair_hybrid';
  },
  signal?: AbortSignal
): Promise<RagGenerateResponse> {
  return requestJson<RagGenerateResponse>('/api/rag/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs: HYBRID_SEARCH_TIMEOUT_MS,
  });
}
