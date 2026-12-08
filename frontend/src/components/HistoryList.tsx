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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">{t('history.title')}</h2>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-500/10 px-3 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t('history.clearAll')}
        </button>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout
            className="glass-card flex items-center gap-3 rounded-2xl p-3 shadow-soft"
          >
            <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
              {item.thumbnail ? (
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-muted">
                  <Film className="h-5 w-5" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-muted">
                <span className="rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-semibold text-indigo-500">
                  {item.formatLabel}
                </span>
                <span>{new Date(item.date).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void handleAgain(item)}
                aria-label={t('history.downloadAgain')}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                aria-label="Delete history item"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-rose-500"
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
