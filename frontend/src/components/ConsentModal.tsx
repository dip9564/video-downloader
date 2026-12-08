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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-title"
            className="glass-card w-full max-w-md rounded-3xl p-6 shadow-2xl"
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl brand-gradient text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 id="consent-title" className="text-lg font-bold text-ink">
              {t('consent.title')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t('consent.body')}</p>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-surface-muted/60 p-3.5 dark:border-zinc-700/80">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs font-medium leading-relaxed text-ink">
                {t('consent.checkbox')}{' '}
                <Link to="/legal" className="text-indigo-500 underline" onClick={onCancel}>
                  {t('legal.terms')}
                </Link>
              </span>
            </label>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-200/80 px-4 text-sm font-semibold text-ink-muted hover:bg-surface-muted dark:border-zinc-700"
              >
                {t('consent.cancel')}
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={!checked}
                onClick={onAccept}
                className="min-h-[44px] flex-1 rounded-2xl brand-gradient px-4 text-sm font-semibold text-white shadow-md disabled:cursor-not-allowed disabled:opacity-45"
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
