import type {
  BatchDownloadRequestPayload,
  DMCAReportPayload,
  DMCAReportResponse,
  DownloadRequestPayload,
  HealthResponse,
  InfoResponse,
  JobPublic,
} from '../types/api';

const rawBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = rawBase ? `${rawBase}/api` : '/api';

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { timeoutMs = 45000, ...init } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

    if (!res.ok) {
      let code = 'INTERNAL_ERROR';
      let message = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        if (body && typeof body === 'object') {
          code = body.code || code;
          message = body.message || body.detail || message;
        }
      } catch {
        if (res.status === 429) {
          code = 'RATE_LIMITED';
          message = 'Too many requests. Please wait a moment.';
        } else if (res.status >= 500) {
          code = 'SERVER_OFFLINE';
          message = 'Server is starting up or temporarily unavailable.';
        }
      }
      throw new ApiClientError(code, message, res.status);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('SERVER_COLD_START', 'Server took too long to respond.', 504);
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      'Unable to reach the server. Check your internet connection.',
      0,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export function getFileDownloadUrl(jobId: string): string {
  return `${API_BASE}/file/${encodeURIComponent(jobId)}`;
}

export const api = {
  health(timeoutMs = 15000): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/health', { method: 'GET', timeoutMs });
  },

  fetchInfo(url: string): Promise<InfoResponse> {
    return requestJson<InfoResponse>('/info', {
      method: 'POST',
      body: JSON.stringify({ url }),
      timeoutMs: 60000,
    });
  },

  startDownload(payload: DownloadRequestPayload): Promise<{ job_id: string }> {
    return requestJson<{ job_id: string }>('/download', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  startBatchDownload(
    payload: BatchDownloadRequestPayload,
  ): Promise<{ job_ids: string[]; zip_job_id?: string | null }> {
    return requestJson<{ job_ids: string[]; zip_job_id?: string | null }>('/download/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getJob(jobId: string): Promise<JobPublic> {
    return requestJson<JobPublic>(`/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' });
  },

  async headFile(jobId: string): Promise<{
    ok: boolean;
    status: number;
    contentLength: number | null;
    contentType: string | null;
  }> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(getFileDownloadUrl(jobId), {
        method: 'HEAD',
        signal: controller.signal,
      });
      const lenHeader = res.headers.get('content-length');
      const parsedLen = lenHeader !== null ? Number(lenHeader) : NaN;
      return {
        ok: res.status === 200,
        status: res.status,
        contentLength: Number.isFinite(parsedLen) ? parsedLen : null,
        contentType: res.headers.get('content-type'),
      };
    } catch {
      return { ok: false, status: 0, contentLength: null, contentType: null };
    } finally {
      window.clearTimeout(timer);
    }
  },

  cancelJob(jobId: string): Promise<JobPublic> {
    return requestJson<JobPublic>(`/jobs/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    });
  },

  submitReport(payload: DMCAReportPayload): Promise<DMCAReportResponse> {
    return requestJson<DMCAReportResponse>('/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
