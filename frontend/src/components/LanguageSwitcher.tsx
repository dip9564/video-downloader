import { useI18n } from '../i18n';
import type { LanguageCode } from '../stores/useSettingsStore';

const LANGUAGES: { code: LanguageCode; short: string; label: string }[] = [
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'hi', short: 'HI', label: 'हिन्दी' },
  { code: 'bn', short: 'BN', label: 'বাংলা' },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useI18n();

  return (
    <div className="grid grid-cols-3 gap-1 rounded-control bg-surface-2 p-1">
      {LANGUAGES.map((lang) => {
        const active = language === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => setLanguage(lang.code)}
            aria-label={`Switch language to ${lang.label}`}
            className={`relative min-h-[44px] rounded-chip px-3 text-xs font-semibold transition-colors duration-150 ${
              active ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            <span>{compact ? lang.short : `${lang.short} · ${lang.label}`}</span>
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0 h-[2px] bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
