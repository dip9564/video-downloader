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
        className={`flex h-[52px] items-center gap-1.5 rounded-control border bg-surface px-1.5 transition-all duration-150 ${
          focused
            ? 'border-accent ring-[3px] ring-accent-tint'
            : 'border-border hover:border-border-strong'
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
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none disabled:opacity-60 sm:text-base"
        />

        {value ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              onChange('');
              setValidationError(null);
              inputRef.current?.focus();
            }}
            aria-label={t('input.clear')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void handlePasteButton()}
            disabled={disabled}
            aria-label={t('input.paste')}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-chip px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <ClipboardPaste className="h-4 w-4" />
            <span>{t('input.paste')}</span>
          </motion.button>
        )}

        <motion.button
          type="submit"
          whileTap={{ scale: 0.98 }}
          disabled={disabled || loading || !value.trim()}
          aria-label={t('input.fetch')}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-chip bg-accent px-4 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-3"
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
        <p role="alert" className="mt-2 px-1 text-xs font-medium text-error">
          {validationError}
        </p>
      )}
    </form>
  );
}
