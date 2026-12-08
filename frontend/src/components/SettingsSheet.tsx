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
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-ink">{t('settings.title')}</h2>

      {/* Theme */}
      <div className="glass-card rounded-3xl p-4 shadow-soft">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          {t('settings.theme')}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {themes.map(({ id, label, Icon }) => {
            const active = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-500/12 text-indigo-500'
                    : 'border-slate-200/80 text-ink dark:border-zinc-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Defaults */}
      <div className="glass-card space-y-4 rounded-3xl p-4 shadow-soft">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
            {t('settings.defaultQuality')}
          </label>
          <select
            value={defaultQuality}
            onChange={(e) => setDefaultQuality(Number(e.target.value))}
            className="min-h-[46px] w-full rounded-2xl border border-slate-200/80 bg-surface-elevated px-3 text-sm font-medium text-ink dark:border-zinc-800"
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
          <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
            {t('settings.defaultFormat')}
          </label>
          <select
            value={defaultFormat}
            onChange={(e) => setDefaultFormat(e.target.value as DefaultFormat)}
            className="min-h-[46px] w-full rounded-2xl border border-slate-200/80 bg-surface-elevated px-3 text-sm font-medium text-ink dark:border-zinc-800"
          >
            <option value="mp4">MP4 (Video)</option>
            <option value="webm">WebM (Video)</option>
            <option value="mp3">MP3 (Audio)</option>
            <option value="m4a">M4A (Audio)</option>
            <option value="opus">OPUS (Audio)</option>
          </select>
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface-muted/60 p-3.5">
          <div>
            <p className="text-sm font-semibold text-ink">{t('settings.autoSave')}</p>
            <p className="text-xs text-ink-muted">{t('settings.autoSaveDesc')}</p>
          </div>
          <input
            type="checkbox"
            checked={autoSave}
            onChange={(e) => setAutoSave(e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
        </label>
      </div>

      {/* Language */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 shadow-soft">
        <p className="text-sm font-semibold text-ink">{t('settings.language')}</p>
        <LanguageSwitcher />
      </div>

      {/* Legal links */}
      <div className="glass-card space-y-2 rounded-3xl p-4 shadow-soft">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          {t('settings.legalLinks')}
        </p>
        <Link
          to="/legal?tab=terms"
          className="flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          <FileText className="h-4 w-4 text-indigo-500" />
          {t('legal.terms')}
        </Link>
        <Link
          to="/legal?tab=privacy"
          className="flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          <Shield className="h-4 w-4 text-indigo-500" />
          {t('legal.privacy')}
        </Link>
        <Link
          to="/legal?tab=dmca"
          className="flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          <Shield className="h-4 w-4 text-rose-500" />
          {t('legal.dmca')}
        </Link>
      </div>
    </div>
  );
}
