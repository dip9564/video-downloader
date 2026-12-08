import { WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-sm py-12 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
        <WifiOff className="h-8 w-8" />
      </div>
      <h1 className="text-lg font-bold text-ink">You are offline</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Reconnect to the internet to inspect video links and download media.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-5 min-h-[44px] rounded-2xl brand-gradient px-5 text-sm font-semibold text-white"
      >
        Retry Connection
      </button>
    </div>
  );
}
