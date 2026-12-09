import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJobsStore } from '../stores/useJobsStore';
import { EmptyState } from './EmptyState';
import { ProgressCard } from './ProgressCard';

export function QueueSheet() {
  const { t } = useI18n();
  const { queueOpen, setQueueOpen, order, jobs } = useJobsStore();

  return (
    <AnimatePresence>
      {queueOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={() => setQueueOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 md:items-center md:justify-end"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={0.15}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100) setQueueOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('queue.title')}
            className="flex max-h-[82dvh] w-full flex-col rounded-t-sheet border border-border bg-bg p-4 md:m-4 md:h-[calc(100dvh-2rem)] md:max-h-none md:max-w-md md:rounded-card"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong md:hidden" />

            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-ink">{t('queue.title')}</h2>
                {order.length > 0 && (
                  <span className="rounded-chip bg-accent-tint px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
                    {order.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                aria-label="Close queue"
                className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pb-4">
              {order.length === 0 ? (
                <EmptyState
                  variant="queue"
                  title={t('queue.emptyTitle')}
                  description={t('queue.emptyBody')}
                />
              ) : (
                order.map((id) => {
                  const job = jobs[id];
                  if (!job) return null;
                  return <ProgressCard key={id} job={job} compact />;
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
