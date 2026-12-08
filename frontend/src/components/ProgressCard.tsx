import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { formatBytes, formatEta, formatSpeed } from '../lib/utils';
import { useJobsStore, type QueuedJob } from '../stores/useJobsStore';

const STAGES = ['queued', 'downloading', 'merging', 'converting', 'done'] as const;

function getStageIndex(status: QueuedJob['status']): number {
  const idx = STAGES.indexOf(status as (typeof STAGES)[number]);
  return idx === -1 ? 0 : idx;
}

export function ProgressCard({
  job,
  compact = false,
}: {
  job: QueuedJob;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const { cancelJob, retryJob, removeJob, saveJobFile, verifyingSave } = useJobsStore();
  const isVerifyingSave = Boolean(verifyingSave[job.job_id]);

  const isActive =
    job.status === 'queued' ||
    job.status === 'downloading' ||
    job.status === 'merging' ||
    job.status === 'converting';
  const isDone = job.status === 'done';
  const isError = job.status === 'error' || job.status === 'cancelled';

  const currentStageIdx = getStageIndex(job.status);
  const pct = Math.min(100, Math.max(0, Math.round(job.progress || 0)));

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-3xl p-4 shadow-soft"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-indigo-500/12 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-500">
              {job.formatLabel || job.kind}
            </span>
            <span
              className={`text-xs font-semibold ${
                isDone
                  ? 'text-emerald-500'
                  : isError
                    ? 'text-rose-500'
                    : 'text-indigo-500'
              }`}
            >
              {t(`progress.${job.status}`)}
            </span>
          </div>
          <h3 className="mt-1.5 truncate text-sm font-semibold text-ink">
            {job.title || job.filename || job.url}
          </h3>
        </div>

        <div className="flex items-center gap-1">
          {isActive && (
            <button
              type="button"
              onClick={() => void cancelJob(job.job_id)}
              aria-label={t('progress.cancel')}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-rose-500/10 hover:text-rose-500"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {!isActive && (
            <button
              type="button"
              onClick={() => removeJob(job.job_id)}
              aria-label={t('progress.remove')}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-ink">{pct}%</span>
          {isActive && (
            <span className="text-ink-muted">
              {formatSpeed(job.speed)} • {t('progress.eta')}: {formatEta(job.eta)}
            </span>
          )}
          {isDone && job.file_size && (
            <span className="text-ink-muted">{formatBytes(job.file_size)}</span>
          )}
        </div>
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Download progress for ${job.title || 'media'}`}
          className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
        >
          <motion.div
            className={`h-full rounded-full ${
              isDone ? 'bg-emerald-500' : isError ? 'bg-rose-500' : 'brand-gradient'
            }`}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ ease: 'easeOut', duration: 0.25 }}
          />
        </div>
      </div>

      {/* Stage stepper */}
      {!compact && !isError && (
        <div className="mt-3 flex items-center justify-between gap-1 text-[10px] font-medium">
          {STAGES.map((stage, idx) => {
            const reached = isDone || idx <= currentStageIdx;
            return (
              <div key={stage} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className={`h-1.5 w-full rounded-full ${
                    reached ? (isDone ? 'bg-emerald-500' : 'bg-indigo-500') : 'bg-surface-muted'
                  }`}
                />
                <span className={reached ? 'text-ink' : 'text-ink-muted'}>
                  {t(`progress.${stage}`)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Downloaded / total bytes */}
      {isActive && (job.downloaded_bytes || job.total_bytes) && (
        <p className="mt-2 text-[11px] text-ink-muted tabular-nums">
          {formatBytes(job.downloaded_bytes)} / {formatBytes(job.total_bytes)}
        </p>
      )}

      {/* Error feedback */}
      {isError && job.error_message && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{job.error_message}</span>
        </div>
      )}

      {/* Actions */}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {isDone && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={isVerifyingSave}
            onClick={() => void saveJobFile(job.job_id)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
          >
            {isVerifyingSave ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/20"
              >
                <Check className="h-3.5 w-3.5" />
              </motion.span>
            )}
            <Download className="h-4 w-4" />
            <span>
              {t('progress.save')}
              {job.file_size ? ` (${formatBytes(job.file_size)})` : ''}
            </span>
          </motion.button>
        )}

        {isError && job.requestPayload && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void retryJob(job.job_id)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl brand-gradient px-4 text-xs font-bold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t('progress.retry')}</span>
          </motion.button>
        )}

        {isActive && (
          <div className="inline-flex min-h-[40px] items-center gap-2 text-xs text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
            <span>{t(`progress.${job.status}`)}…</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
