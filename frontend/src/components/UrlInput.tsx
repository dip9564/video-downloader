import { type ClipboardEvent, type FormEvent, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ClipboardPaste, Loader2, Search, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { extractFirstUrl, isValidMediaUrl } from '../lib/utils';
import { useToastStore } from '../stores/useToastStore';

interface UrlInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (url: string) => void;
  loading: boolean;
  disabled?: boolean;
}

export function UrlInput({ value, onChange, onSubmit, loading, disabled }: UrlInputProps) {
  const { t } = useI18n();
  const pushToast = useToastStore((s) => s.push);
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const trySubmit = (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!isValidMediaUrl(trimmed)) {
      setValidationError(t('input.invalidUrl'));
      return;
    }
    setValidationError(null);
    onSubmit(trimmed);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (disabled || loading) return;
    trySubmit(value);
  };

  const handlePasteEvent = (e: ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData('text');
    const extracted = extractFirstUrl(pastedText);
    if (extracted && isValidMediaUrl(extracted)) {
      e.preventDefault();
      onChange(extracted);
      setValidationError(null);
      if (!disabled && !loading) {
        onSubmit(extracted);
      }
    }
  };

  const handlePasteButton = async () => {
    if (disabled) return;
    if (navigator.clipboard && navigator.clipboard.readText) {
      try {
        const text = await navigator.clipboard.readText();
        const extracted = extractFirstUrl(text) || text.trim();
        if (extracted) {
          onChange(extracted);
          if (isValidMediaUrl(extracted)) {
            setValidationError(null);
            onSubmit(extracted);
          } else {
            setValidationError(t('input.invalidUrl'));
          }
          return;
        }
      } catch {
        // Fallback below when clipboard permission is denied
      }
    }
    inputRef.current?.focus();
    pushToast('Tap and hold inside the box to paste your link.', 'info');
  };

  return (
    <form onSubmit={handleFormSubmit} className="w-full" noValidate>
      <div
        className={`glass-card flex items-center gap-1.5 rounded-2xl p-2 transition-all duration-200 ${
          focused ? 'border-indigo-500/70 shadow-glow' : 'shadow-soft'
        }`}
      >
        <input
          ref={inputRef}
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPaste={handlePasteEvent}
          onChange={(e) => {
            onChange(e.target.value);
            if (validationError) setValidationError(null);
          }}
          placeholder={t('input.placeholder')}
          aria-label="Video or playlist URL"
          disabled={disabled}
          className="min-h-[46px] min-w-0 flex-1 bg-transparent px-3 text-base text-ink placeholder:text-ink-muted focus:outline-none disabled:opacity-60"
        />

        {value ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => {
              onChange('');
              setValidationError(null);
              inputRef.current?.focus();
            }}
            aria-label={t('input.clear')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void handlePasteButton()}
            disabled={disabled}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-surface-muted px-3 text-xs font-semibold text-ink hover:bg-slate-200/80 dark:hover:bg-zinc-700"
          >
            <ClipboardPaste className="h-4 w-4 text-indigo-500" />
            <span>{t('input.paste')}</span>
          </motion.button>
        )}

        <motion.button
          type="submit"
          whileTap={{ scale: 0.97 }}
          disabled={disabled || loading || !value.trim()}
          aria-label={t('input.fetch')}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl brand-gradient px-4 text-sm font-semibold text-white shadow-md transition disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">{t('input.fetch')}</span>
        </motion.button>
      </div>

      {validationError && (
        <p role="alert" className="mt-2 px-1 text-xs font-medium text-rose-500">
          {validationError}
        </p>
      )}
    </form>
  );
}
