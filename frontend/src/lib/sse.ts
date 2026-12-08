import { APP_CONFIG } from '../config/app';
import type { JobPublic } from '../types/api';
import { API_BASE, api } from './api';

export function subscribeJobProgress(
  jobId: string,
  onUpdate: (job: JobPublic) => void,
  onError?: (err: Error) => void,
): () => void {
  let closed = false;
  let source: EventSource | null = null;
  let pollTimer: number | null = null;
  let reconnectAttempts = 0;

  const isTerminal = (status: JobPublic['status']) =>
    status === 'done' || status === 'error' || status === 'cancelled';

  const cleanup = () => {
    closed = true;
    if (source) {
      source.close();
      source = null;
    }
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    if (closed || pollTimer !== null) return;
    const pollOnce = async () => {
      if (closed) return;
      try {
        const snapshot = await api.getJob(jobId);
        onUpdate(snapshot);
        if (isTerminal(snapshot.status)) {
          cleanup();
        }
      } catch (err) {
        if (onError && err instanceof Error) onError(err);
      }
    };
    void pollOnce();
    pollTimer = window.setInterval(() => {
      void pollOnce();
    }, APP_CONFIG.ssePollFallbackMs);
  };

  const connectSse = () => {
    if (closed || typeof EventSource === 'undefined') {
      startPolling();
      return;
    }

    source = new EventSource(`${API_BASE}/progress/${encodeURIComponent(jobId)}`);

    source.addEventListener('progress', (event) => {
      if (closed) return;
      reconnectAttempts = 0;
      try {
        const data = JSON.parse((event as MessageEvent).data) as JobPublic;
        onUpdate(data);
        if (isTerminal(data.status)) {
          cleanup();
        }
      } catch {
        // Ignore malformed frame
      }
    });

    source.onerror = () => {
      if (closed) return;
      source?.close();
      source = null;
      reconnectAttempts += 1;
      if (reconnectAttempts <= 2) {
        window.setTimeout(connectSse, 1000 * reconnectAttempts);
      } else {
        startPolling();
      }
    };
  };

  connectSse();
  return cleanup;
}
