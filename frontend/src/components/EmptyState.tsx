import type { ReactNode } from 'react';

interface EmptyStateProps {
  variant: 'home' | 'queue' | 'history';
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ variant, title, description, action }: EmptyStateProps) {
  return (
    <div className="surface-card flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-control bg-surface-2">
        {variant === 'home' && (
          <svg viewBox="0 0 48 48" className="h-9 w-9 text-ink-3" fill="none" aria-hidden="true">
            <rect x="6" y="10" width="36" height="24" rx="4" stroke="currentColor" strokeWidth="2" />
            <path d="M21 18l9 4-9 4v-8z" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
            <path d="M16 39h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {variant === 'queue' && (
          <svg viewBox="0 0 48 48" className="h-9 w-9 text-ink-3" fill="none" aria-hidden="true">
            <path d="M24 10v19m0 0-7-7m7 7 7-7" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10 35h28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {variant === 'history' && (
          <svg viewBox="0 0 48 48" className="h-9 w-9 text-ink-3" fill="none" aria-hidden="true">
            <circle cx="24" cy="24" r="15" stroke="currentColor" strokeWidth="2" />
            <path d="M24 16v9l6 4" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-xs text-sm text-ink-2">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
