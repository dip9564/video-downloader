import { Clock, Home, Layers, Settings } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useJobsStore } from '../stores/useJobsStore';

export function BottomNav() {
  const { t } = useI18n();
  const jobs = useJobsStore((s) => s.jobs);
  const activeCount = Object.values(jobs).filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'downloading' ||
      j.status === 'merging' ||
      j.status === 'converting',
  ).length;

  const items = [
    { to: '/', label: t('nav.home'), Icon: Home, badge: 0 },
    { to: '/queue', label: t('nav.queue'), Icon: Layers, badge: activeCount },
    { to: '/history', label: t('nav.history'), Icon: Clock, badge: 0 },
    { to: '/settings', label: t('nav.settings'), Icon: Settings, badge: 0 },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="bottom-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
        {items.map(({ to, label, Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-control text-[11px] font-semibold transition-colors duration-150 ${
                isActive ? 'text-accent' : 'text-ink-2 hover:text-ink'
              }`
            }
          >
            <div className="relative">
              <Icon className="h-5 w-5" />
              {badge > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-chip bg-accent px-1 text-[10px] font-bold text-accent-fg tabular-nums">
                  {badge}
                </span>
              )}
            </div>
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
