import { WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="surface-card mx-auto max-w-sm p-8 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-control bg-surface-2 text-warning">
        <WifiOff className="h-7 w-7" />
      </div>
      <h1 className="font-display text-lg font-bold text-ink">You are offline</h1>
      <p className="mt-2 text-sm text-ink-2">
        Reconnect to the internet to inspect video links and download media.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-5 min-h-[46px] rounded-control bg-accent px-5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
      >
        Retry Connection
      </button>
    </div>
  );
}
