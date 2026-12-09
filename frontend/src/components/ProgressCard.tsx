import { Fragment } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="surface-card p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-chip bg-surface-2 px-2 py-0.5 font-semibold uppercase text-ink-2">
              {job.formatLabel || job.kind}
            </span>
            <span
              className={`font-semibold ${
                isDone ? 'text-success' : isError ? 'text-error' : 'text-accent'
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
              className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-error"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {!isActive && (
            <button
              type="button"
              onClick={() => removeJob(job.job_id)}
              aria-label={t('progress.remove')}
              className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Thin 6px progress bar */}
      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-ink">{pct}%</span>
          {isActive && (job.downloaded_bytes || job.total_bytes) ? (
            <span className="text-ink-3">
              {formatBytes(job.downloaded_bytes)} / {formatBytes(job.total_bytes)}
            </span>
          ) : isDone && job.file_size ? (
            <span className="text-ink-2">{formatBytes(job.file_size)}</span>
          ) : null}
        </div>
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Download progress for ${job.title || 'media'}`}
          className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
        >
          <motion.div
            className={`h-full rounded-full ${
              isDone ? 'bg-success' : isError ? 'bg-error' : 'bg-accent'
            }`}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ ease: 'easeOut', duration: 0.2 }}
          />
        </div>
        {isActive && (
          <p className="mt-1.5 text-xs text-ink-3 tabular-nums">
            {formatSpeed(job.speed)} · {t('progress.eta')}: {formatEta(job.eta)}
          </p>
        )}
      </div>

      {/* Single text status line */}
      {!compact && !isError && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          {isActive && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />}
          {STAGES.map((stage, idx) => {
            const isCurrent = !isDone && idx === currentStageIdx;
            const isPast = isDone ? idx < STAGES.length - 1 : idx < currentStageIdx;
            const isReadyDone = isDone && idx === STAGES.length - 1;
            return (
              <Fragment key={stage}>
                {idx > 0 && <span className="text-ink-3">→</span>}
                <span
                  className={
                    isCurrent
                      ? 'font-semibold text-ink'
                      : isReadyDone
                        ? 'font-semibold text-success'
                        : isPast
                          ? 'text-ink-3'
                          : 'text-ink-3/60'
                  }
                >
                  {t(`progress.${stage}`)}
                </span>
              </Fragment>
            );
          })}
        </div>
      )}

      {/* Error feedback */}
      {isError && job.error_message && (
        <div className="mt-3 flex items-center gap-2 border-l-2 border-error pl-3 text-xs text-error">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{job.error_message}</span>
        </div>
      )}

      {/* Actions */}
      {(isDone || (isError && job.requestPayload)) && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {isDone && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              disabled={isVerifyingSave}
              onClick={() => void saveJobFile(job.job_id)}
              className="inline-flex h-[48px] flex-1 items-center justify-center gap-2 rounded-control bg-success px-4 text-sm font-semibold text-success-fg transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
            >
              {isVerifyingSave ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  aria-hidden="true"
                >
                  <motion.path
                    d="M5 13l4 4L19 7"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="24"
                    initial={{ strokeDashoffset: 24 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  />
                </svg>
              )}
              <Download className="h-4 w-4" />
              <span className="tabular-nums">
                {t('progress.save')}
                {job.file_size ? ` (${formatBytes(job.file_size)})` : ''}
              </span>
            </motion.button>
          )}

          {isError && job.requestPayload && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => void retryJob(job.job_id)}
              className="inline-flex h-[48px] flex-1 items-center justify-center gap-2 rounded-control bg-accent px-4 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('progress.retry')}</span>
            </motion.button>
          )}
        </div>
      )}
    </motion.div>
  );
}
