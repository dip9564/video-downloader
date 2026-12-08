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
          onClick={() => setQueueOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm md:items-center md:justify-end"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100) setQueueOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('queue.title')}
            className="glass-card flex max-h-[82dvh] w-full flex-col rounded-t-3xl p-4 shadow-2xl md:m-4 md:h-[calc(100dvh-2rem)] md:max-h-none md:max-w-md md:rounded-3xl"
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-zinc-700 md:hidden" />

            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">{t('queue.title')}</h2>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                aria-label="Close queue"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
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
