import { motion } from 'framer-motion';
import { Film, RotateCw, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useHistoryStore, type HistoryItem } from '../stores/useHistoryStore';
import { useJobsStore } from '../stores/useJobsStore';
import { useToastStore } from '../stores/useToastStore';
import { EmptyState } from './EmptyState';

export function HistoryList() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { items, removeItem, clearHistory } = useHistoryStore();
  const enqueueDownload = useJobsStore((s) => s.enqueueDownload);
  const pushToast = useToastStore((s) => s.push);

  const handleAgain = async (item: HistoryItem) => {
    if (item.payload) {
      try {
        await enqueueDownload(item.payload, item.formatLabel);
        pushToast('Added back to download queue.', 'success');
        navigate('/queue');
        return;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Failed to start download', 'error');
      }
    }
    navigate(`/?url=${encodeURIComponent(item.url)}`);
  };

  if (items.length === 0) {
    return (
      <EmptyState
        variant="history"
        title={t('history.emptyTitle')}
        description={t('history.emptyBody')}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
          {t('history.title')}
        </h1>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-chip px-3 text-xs font-semibold text-error transition-colors duration-150 hover:bg-surface-2"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t('history.clearAll')}
        </button>
      </div>

      <div className="surface-card divide-y divide-border overflow-hidden">
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout
            className="flex items-center gap-3 p-3 transition-colors duration-150 hover:bg-surface-2"
          >
            <div className="h-12 w-20 shrink-0 overflow-hidden rounded-chip bg-surface-2">
              {item.thumbnail ? (
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-3">
                  <Film className="h-5 w-5" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{item.title}</p>
              <p className="mt-0.5 text-xs text-ink-3">
                {item.formatLabel} · {new Date(item.date).toLocaleDateString()}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void handleAgain(item)}
                aria-label={t('history.downloadAgain')}
                className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-2 transition-colors duration-150 hover:bg-surface hover:text-accent"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                aria-label="Delete history item"
                className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-3 transition-colors duration-150 hover:bg-surface hover:text-error"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
