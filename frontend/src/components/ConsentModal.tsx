import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

interface ConsentModalProps {
  open: boolean;
  onAccept: () => void;
  onCancel: () => void;
}

export function ConsentModal({ open, onAccept, onCancel }: ConsentModalProps) {
  const { t } = useI18n();
  const [checked, setChecked] = useState(false);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center"
        >
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-title"
            className="surface-card w-full max-w-md p-6"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-control bg-accent-tint text-accent">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 id="consent-title" className="font-display text-xl font-bold text-ink">
              {t('consent.title')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{t('consent.body')}</p>

            <label className="mt-4 flex min-h-[44px] cursor-pointer items-start gap-3 border-y border-border py-3">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-border-strong accent-[var(--accent)]"
              />
              <span className="text-xs font-medium leading-relaxed text-ink">
                {t('consent.checkbox')}{' '}
                <Link
                  to="/legal"
                  className="text-accent underline underline-offset-2"
                  onClick={onCancel}
                >
                  {t('legal.terms')}
                </Link>
              </span>
            </label>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[46px] flex-1 rounded-control border border-border bg-surface-2 px-4 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:text-ink"
              >
                {t('consent.cancel')}
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={!checked}
                onClick={onAccept}
                className="min-h-[46px] flex-1 rounded-control bg-accent px-4 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-3"
              >
                {t('consent.continue')}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
