import { Globe } from 'lucide-react';
import { useI18n } from '../i18n';
import type { LanguageCode } from '../stores/useSettingsStore';

const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useI18n();

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-surface-elevated p-1 dark:border-zinc-800">
      {!compact && <Globe className="ml-2 h-4 w-4 text-ink-muted" />}
      {LANGUAGES.map((lang) => {
        const active = language === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => setLanguage(lang.code)}
            aria-label={`Switch language to ${lang.label}`}
            className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition ${
              active
                ? 'brand-gradient text-white shadow-sm'
                : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
          >
            {compact ? lang.code.toUpperCase() : lang.label}
          </button>
        );
      })}
    </div>
  );
}
