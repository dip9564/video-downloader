import { create } from 'zustand';
import { api, getFileDownloadUrl } from '../lib/api';
import { subscribeJobProgress } from '../lib/sse';
import { triggerBrowserDownload } from '../lib/utils';
import type {
  BatchDownloadRequestPayload,
  DownloadRequestPayload,
  JobKind,
  JobPublic,
} from '../types/api';
import { useHistoryStore } from './useHistoryStore';
import { useSettingsStore } from './useSettingsStore';
import { useToastStore } from './useToastStore';

export interface QueuedJob extends JobPublic {
  requestPayload?: DownloadRequestPayload;
  formatLabel?: string;
  autoSaved?: boolean;
}

const MIN_MEDIA_BYTES = 10 * 1024; // 10 KB safety floor for media/archive files

interface JobsState {
  jobs: Record<string, QueuedJob>;
  order: string[];
  activeJobId: string | null;
  queueOpen: boolean;
  verifyingSave: Record<string, boolean>;
  setQueueOpen: (open: boolean) => void;
  setActiveJobId: (jobId: string | null) => void;
  enqueueDownload: (payload: DownloadRequestPayload, formatLabel: string) => Promise<string>;
  enqueueBatch: (payload: BatchDownloadRequestPayload) => Promise<void>;
  saveJobFile: (jobId: string) => Promise<boolean>;
  cancelJob: (jobId: string) => Promise<void>;
  retryJob: (jobId: string) => Promise<void>;
  removeJob: (jobId: string) => void;
}

const unsubscribers = new Map<string, () => void>();
const handledCompletion = new Set<string>();

function createInitialJob(
  jobId: string,
  url: string,
  kind: JobKind,
  title?: string | null,
  thumbnail?: string | null,
  requestPayload?: DownloadRequestPayload,
  formatLabel?: string,
): QueuedJob {
  const now = new Date().toISOString();
  return {
    job_id: jobId,
    url,
    kind,
    status: 'queued',
    progress: 0,
    title: title || null,
    thumbnail: thumbnail || null,
    created_at: now,
    updated_at: now,
    requestPayload,
    formatLabel,
    autoSaved: false,
  };
}

export const useJobsStore = create<JobsState>((set, get) => {
  const trackJob = (jobId: string) => {
    if (unsubscribers.has(jobId)) return;
    const unsub = subscribeJobProgress(jobId, (snapshot) => {
      set((state) => {
        const existing = state.jobs[jobId];
        if (!existing) return state;
        return {
          jobs: {
            ...state.jobs,
            [jobId]: {
              ...existing,
              ...snapshot,
            },
          },
        };
      });

      if (snapshot.status === 'done' && !handledCompletion.has(jobId)) {
        handledCompletion.add(jobId);
        const current = get().jobs[jobId];
        const autoSave = useSettingsStore.getState().autoSave;
        useHistoryStore.getState().addItem({
          url: snapshot.url,
          title: snapshot.title || snapshot.filename || 'Media Download',
          thumbnail: snapshot.thumbnail,
          formatLabel: current?.formatLabel || snapshot.kind.toUpperCase(),
          kind: snapshot.kind,
          payload: current?.requestPayload,
        });

        if (autoSave) {
          void get().saveJobFile(jobId);
        }
        useToastStore.getState().push(`${snapshot.filename || 'File'} is ready!`, 'success');
      } else if (snapshot.status === 'error' && !handledCompletion.has(jobId)) {
        handledCompletion.add(jobId);
        useToastStore.getState().push(snapshot.error_message || 'Download failed', 'error');
      }
    });
    unsubscribers.set(jobId, unsub);
  };

  return {
    jobs: {},
    order: [],
    activeJobId: null,
    queueOpen: false,
    verifyingSave: {},
    setQueueOpen: (queueOpen) => set({ queueOpen }),
    setActiveJobId: (activeJobId) => set({ activeJobId }),

    saveJobFile: async (jobId) => {
      const current = get().jobs[jobId];
      if (!current) return false;

      set((state) => ({
        verifyingSave: { ...state.verifyingSave, [jobId]: true },
      }));

      try {
        const head = await api.headFile(jobId);
        const realSize = head.contentLength ?? current.file_size ?? null;
        const minSize = MIN_MEDIA_BYTES;
        const looksLikeJsonError =
          head.contentType !== null && head.contentType.toLowerCase().includes('application/json');

        if (!head.ok || looksLikeJsonError || realSize === null || realSize < minSize) {
          const reason = !head.ok
            ? `File unavailable (HTTP ${head.status || 'network error'}). Please retry.`
            : 'Downloaded file is smaller than expected or corrupted. Please retry.';
          set((state) => {
            const ex = state.jobs[jobId];
            if (!ex) return state;
            return {
              jobs: {
                ...state.jobs,
                [jobId]: {
                  ...ex,
                  status: 'error',
                  file_size: realSize,
                  error_code: 'DOWNLOAD_FAILED',
                  error_message: reason,
                },
              },
            };
          });
          useToastStore.getState().push(reason, 'error');
          return false;
        }

        triggerBrowserDownload(getFileDownloadUrl(jobId), current.filename);
        set((state) => {
          const ex = state.jobs[jobId];
          if (!ex) return state;
          return {
            jobs: {
              ...state.jobs,
              [jobId]: { ...ex, file_size: realSize, autoSaved: true },
            },
          };
        });
        return true;
      } finally {
        set((state) => {
          const next = { ...state.verifyingSave };
          delete next[jobId];
          return { verifyingSave: next };
        });
      }
    },

    enqueueDownload: async (payload, formatLabel) => {
      const { job_id } = await api.startDownload(payload);
      const initial = createInitialJob(
        job_id,
        payload.url,
        payload.kind,
        payload.title_hint,
        payload.thumbnail_hint,
        payload,
        formatLabel,
      );
      set((state) => ({
        jobs: { ...state.jobs, [job_id]: initial },
        order: [job_id, ...state.order.filter((id) => id !== job_id)],
        activeJobId: job_id,
      }));
      trackJob(job_id);
      return job_id;
    },

    enqueueBatch: async (payload) => {
      const res = await api.startBatchDownload(payload);
      const newJobs: Record<string, QueuedJob> = {};
      const newOrder: string[] = [];

      if (res.zip_job_id) {
        newJobs[res.zip_job_id] = createInitialJob(
          res.zip_job_id,
          payload.items[0]?.url || '',
          'zip',
          `${payload.playlist_title || 'Playlist'} (ZIP)`,
          null,
          undefined,
          'ZIP Archive',
        );
        newOrder.push(res.zip_job_id);
      }

      res.job_ids.forEach((id, idx) => {
        const item = payload.items[idx];
        newJobs[id] = createInitialJob(
          id,
          item?.url || '',
          payload.kind,
          item?.title || `Item ${idx + 1}`,
          null,
          {
            url: item?.url || '',
            kind: payload.kind,
            height: payload.height,
            ext: payload.ext,
            audio_bitrate: payload.audio_bitrate,
            title_hint: item?.title,
          },
          payload.ext?.toUpperCase() || payload.kind.toUpperCase(),
        );
        newOrder.push(id);
      });

      set((state) => ({
        jobs: { ...state.jobs, ...newJobs },
        order: [...newOrder, ...state.order],
        activeJobId: res.zip_job_id || res.job_ids[0] || state.activeJobId,
        queueOpen: true,
      }));

      newOrder.forEach((id) => trackJob(id));
    },

    cancelJob: async (jobId) => {
      try {
        const updated = await api.cancelJob(jobId);
        set((state) => {
          const existing = state.jobs[jobId];
          if (!existing) return state;
          return {
            jobs: {
              ...state.jobs,
              [jobId]: { ...existing, ...updated },
            },
          };
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to cancel job';
        useToastStore.getState().push(msg, 'error');
      }
    },

    retryJob: async (jobId) => {
      const existing = get().jobs[jobId];
      if (!existing?.requestPayload) return;
      await get().enqueueDownload(
        existing.requestPayload,
        existing.formatLabel || existing.kind.toUpperCase(),
      );
    },

    removeJob: (jobId) => {
      const unsub = unsubscribers.get(jobId);
      if (unsub) {
        unsub();
        unsubscribers.delete(jobId);
      }
      set((state) => {
        const nextJobs = { ...state.jobs };
        delete nextJobs[jobId];
        return {
          jobs: nextJobs,
          order: state.order.filter((id) => id !== jobId),
          activeJobId: state.activeJobId === jobId ? null : state.activeJobId,
        };
      });
    },
  };
});
