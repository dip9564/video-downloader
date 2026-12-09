import { FileText, Monitor, Moon, Shield, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import {
  useSettingsStore,
  type DefaultFormat,
  type ThemeMode,
} from '../stores/useSettingsStore';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SettingsSheet() {
  const { t } = useI18n();
  const {
    theme,
    defaultQuality,
    defaultFormat,
    autoSave,
    setTheme,
    setDefaultQuality,
    setDefaultFormat,
    setAutoSave,
  } = useSettingsStore();

  const themes: { id: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { id: 'system', label: t('settings.themeSystem'), Icon: Monitor },
    { id: 'light', label: t('settings.themeLight'), Icon: Sun },
    { id: 'dark', label: t('settings.themeDark'), Icon: Moon },
  ];

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
        {t('settings.title')}
      </h1>

      {/* Language at top as requested */}
      <section className="surface-card space-y-3 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
          {t('settings.language')}
        </p>
        <LanguageSwitcher />
      </section>

      {/* Theme */}
      <section className="surface-card space-y-3 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
          {t('settings.theme')}
        </p>
        <div className="grid grid-cols-3 gap-1 rounded-control bg-surface-2 p-1">
          {themes.map(({ id, label, Icon }) => {
            const active = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`relative flex min-h-[44px] items-center justify-center gap-2 rounded-chip text-xs font-semibold transition-colors duration-150 ${
                  active ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent' : ''}`} />
                <span>{label}</span>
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
      </section>

      {/* Defaults */}
      <section className="surface-card space-y-4 p-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-3">
            {t('settings.defaultQuality')}
          </label>
          <select
            value={defaultQuality}
            onChange={(e) => setDefaultQuality(Number(e.target.value))}
            className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3 text-sm font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value={2160}>4K (2160p)</option>
            <option value={1440}>2K (1440p)</option>
            <option value={1080}>1080p HD</option>
            <option value={720}>720p HD</option>
            <option value={480}>480p</option>
            <option value={360}>360p</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-3">
            {t('settings.defaultFormat')}
          </label>
          <select
            value={defaultFormat}
            onChange={(e) => setDefaultFormat(e.target.value as DefaultFormat)}
            className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3 text-sm font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value="mp4">MP4 (Video)</option>
            <option value="webm">WebM (Video)</option>
            <option value="mp3">MP3 (Audio)</option>
            <option value="m4a">M4A (Audio)</option>
            <option value="opus">OPUS (Audio)</option>
          </select>
        </div>

        <div className="flex min-h-[48px] items-center justify-between gap-3 border-t border-border pt-3">
          <div>
            <p className="text-sm font-semibold text-ink">{t('settings.autoSave')}</p>
            <p className="text-xs text-ink-3">{t('settings.autoSaveDesc')}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSave}
            aria-label={t('settings.autoSave')}
            onClick={() => setAutoSave(!autoSave)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
              autoSave ? 'bg-accent' : 'bg-border-strong'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-surface transition-transform duration-150 ${
                autoSave ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Legal links */}
      <section className="surface-card overflow-hidden">
        <p className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wider text-ink-3">
          {t('settings.legalLinks')}
        </p>
        <div className="divide-y divide-border">
          <Link
            to="/legal?tab=terms"
            className="flex min-h-[48px] items-center gap-3 px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-2 hover:text-accent"
          >
            <FileText className="h-4 w-4 text-ink-2" />
            {t('legal.terms')}
          </Link>
          <Link
            to="/legal?tab=privacy"
            className="flex min-h-[48px] items-center gap-3 px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-2 hover:text-accent"
          >
            <Shield className="h-4 w-4 text-ink-2" />
            {t('legal.privacy')}
          </Link>
          <Link
            to="/legal?tab=dmca"
            className="flex min-h-[48px] items-center gap-3 px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-2 hover:text-accent"
          >
            <Shield className="h-4 w-4 text-error" />
            {t('legal.dmca')}
          </Link>
        </div>
      </section>
    </div>
  );
}
