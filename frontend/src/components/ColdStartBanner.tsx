import { motion } from 'framer-motion';
import { Loader2, ServerCrash } from 'lucide-react';
import { useI18n } from '../i18n';

interface ColdStartBannerProps {
  visible: boolean;
  offline: boolean;
  onRetry: () => void;
}

export function ColdStartBanner({ visible, offline, onRetry }: ColdStartBannerProps) {
  const { t } = useI18n();

  if (!visible && !offline) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="surface-card mb-5 border-l-[3px] border-l-warning p-4"
    >
      <div className="flex items-start gap-3">
        {offline ? (
          <ServerCrash className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        ) : (
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-accent" />
        )}
        <div className="flex-1">
          <p className="text-sm font-semibold text-ink">{t('app.coldStartTitle')}</p>
          <p className="mt-0.5 text-xs text-ink-2">{t('app.coldStartBody')}</p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-accent" />
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-control border border-border bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors duration-150 hover:border-border-strong"
        >
          Retry
        </button>
      </div>
    </motion.div>
  );
}
