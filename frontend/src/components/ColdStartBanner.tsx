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
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-4 overflow-hidden rounded-2xl border border-indigo-500/25 bg-indigo-500/10 p-4"
    >
      <div className="flex items-start gap-3">
        {offline ? (
          <ServerCrash className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
        ) : (
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-indigo-500" />
        )}
        <div className="flex-1">
          <p className="text-sm font-semibold text-ink">{t('app.coldStartTitle')}</p>
          <p className="mt-0.5 text-xs text-ink-muted">{t('app.coldStartBody')}</p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-indigo-500/20">
            <div className="h-full w-1/2 animate-pulse rounded-full brand-gradient" />
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[36px] rounded-xl bg-surface-elevated px-3 text-xs font-semibold text-ink shadow-sm hover:bg-surface-muted"
        >
          Retry
        </button>
      </div>
    </motion.div>
  );
}
