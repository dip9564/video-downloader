import { ArrowDownToLine, Layers, Moon, Sun } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../i18n';
import { useJobsStore } from '../stores/useJobsStore';
import { useSettingsStore } from '../stores/useSettingsStore';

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
    <header className="sticky top-0 z-30 border-b border-border bg-bg">
      <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-accent text-accent-fg">
            <ArrowDownToLine className="h-[18px] w-[18px]" strokeWidth={2.25} />
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-ink">
            {APP_CONFIG.name}
          </span>
        </Link>

        <nav aria-label="Desktop navigation" className="hidden items-center gap-6 lg:flex">
          {[
            { to: '/', label: t('nav.home') },
            { to: '/queue', label: t('nav.queue') },
            { to: '/history', label: t('nav.history') },
            { to: '/settings', label: t('nav.settings') },
          ].map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `relative inline-flex min-h-[44px] items-center px-1 text-sm font-medium transition-colors duration-150 ${
                  isActive ? 'text-ink' : 'text-ink-2 hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-accent"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex h-11 w-11 items-center justify-center rounded-control border border-border bg-surface text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            aria-label="Open download queue"
            className="relative flex h-11 w-11 items-center justify-center rounded-control border border-border bg-surface text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <Layers className="h-[18px] w-[18px]" />
            {activeCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-chip bg-accent px-1 text-[11px] font-bold text-accent-fg tabular-nums">
                {activeCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
