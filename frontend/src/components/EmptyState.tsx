import type { ReactNode } from 'react';

interface EmptyStateProps {
  variant: 'home' | 'queue' | 'history';
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ variant, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300/70 bg-surface-elevated/50 px-6 py-10 text-center dark:border-zinc-700/70">
      <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
        {variant === 'home' && (
          <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none" aria-hidden="true">
            <rect x="8" y="14" width="48" height="32" rx="8" stroke="currentColor" strokeWidth="2.5" />
            <path d="M27 24l12 6-12 6V24z" fill="currentColor" />
            <path d="M22 52h20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )}
        {variant === 'queue' && (
          <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none" aria-hidden="true">
            <path d="M32 14v24m0 0-9-9m9 9 9-9" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="14" y="44" width="36" height="8" rx="4" stroke="currentColor" strokeWidth="2.5" />
          </svg>
        )}
        {variant === 'history' && (
          <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none" aria-hidden="true">
            <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="2.5" />
            <path d="M32 21v12l8 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-xs text-sm text-ink-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
