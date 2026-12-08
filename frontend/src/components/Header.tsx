import { ArrowDownToLine, Clock, Home, Layers, Moon, Settings, Sun } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../i18n';
import { useJobsStore } from '../stores/useJobsStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { LanguageSwitcher } from './LanguageSwitcher';

export function Header() {
  const { t } = useI18n();
  const { theme, setTheme } = useSettingsStore();
  const { jobs, setQueueOpen } = useJobsStore();

  const activeCount = Object.values(jobs).filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'downloading' ||
      j.status === 'merging' ||
      j.status === 'converting',
  ).length;

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => setTheme(isDark ? 'light' : 'dark');

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-surface/80 backdrop-blur-xl dark:border-zinc-800/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl brand-gradient text-white shadow-sm">
            <ArrowDownToLine className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-ink">{APP_CONFIG.name}</span>
        </Link>

        <nav aria-label="Desktop navigation" className="hidden items-center gap-1 lg:flex">
          {[
            { to: '/', label: t('nav.home'), Icon: Home },
            { to: '/queue', label: t('nav.queue'), Icon: Layers },
            { to: '/history', label: t('nav.history'), Icon: Clock },
            { to: '/settings', label: t('nav.settings'), Icon: Settings },
          ].map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-500/12 text-indigo-500'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <LanguageSwitcher compact />
          </div>
          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            aria-label="Open download queue"
            className="relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/80 bg-surface-elevated text-ink hover:bg-surface-muted dark:border-zinc-800"
          >
            <Layers className="h-4 w-4" />
            {activeCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full brand-gradient px-1 text-[10px] font-bold text-white tabular-nums">
                {activeCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/80 bg-surface-elevated text-ink hover:bg-surface-muted dark:border-zinc-800"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
