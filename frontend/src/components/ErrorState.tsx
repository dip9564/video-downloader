import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Globe,
  HardDrive,
  Link2Off,
  Lock,
  Radio,
  RefreshCw,
  ShieldAlert,
  Timer,
  WifiOff,
} from 'lucide-react';

interface ErrorStateProps {
  code?: string;
  message?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

interface ErrorPresentation {
  title: string;
  suggestion: string;
  Icon: typeof AlertTriangle;
}

const ERROR_CATALOG: Record<string, ErrorPresentation> = {
  INVALID_URL: {
    title: 'Invalid link format',
    suggestion: 'Make sure the URL starts with https:// or http:// and has no typos.',
    Icon: Link2Off,
  },
  UNSUPPORTED_SITE: {
    title: 'Unsupported website',
    suggestion: 'This platform or link type is not supported yet. Try a direct video URL.',
    Icon: Globe,
  },
  PRIVATE_OR_LOGIN_REQUIRED: {
    title: 'Private or login-required video',
    suggestion: 'Only public videos can be downloaded without account authentication.',
    Icon: Lock,
  },
  GEO_BLOCKED: {
    title: 'Unavailable in server region',
    suggestion: 'The uploader restricted this video in the server’s region.',
    Icon: Globe,
  },
  AGE_RESTRICTED: {
    title: 'Age-restricted content',
    suggestion: 'This video requires an authenticated session on the source platform.',
    Icon: ShieldAlert,
  },
  LIVE_STREAM_UNSUPPORTED: {
    title: 'Live stream detected',
    suggestion: 'Live broadcasts cannot be saved right now. Wait until the stream finishes.',
    Icon: Radio,
  },
  DRM_PROTECTED: {
    title: 'DRM-protected content',
    suggestion: 'Encrypted streaming platforms (like Netflix or Disney+) cannot be downloaded.',
    Icon: ShieldAlert,
  },
  DOMAIN_BLOCKED: {
    title: 'Platform not supported',
    suggestion: 'DRM-protected streaming services are blocked by policy.',
    Icon: ShieldAlert,
  },
  TOO_LONG: {
    title: 'Video exceeds length limit',
    suggestion: 'Try using the Trim option to save a shorter clip under the limit.',
    Icon: Clock,
  },
  TOO_LARGE: {
    title: 'File exceeds size limit',
    suggestion: 'Choose a lower resolution (e.g., 720p or 480p) or download Audio only.',
    Icon: HardDrive,
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    suggestion: 'Please wait 30–60 seconds before fetching or starting another download.',
    Icon: Timer,
  },
  SERVER_COLD_START: {
    title: 'Server is waking up',
    suggestion: 'The free-tier backend is starting. Give it a few seconds and retry.',
    Icon: RefreshCw,
  },
  SERVER_OFFLINE: {
    title: 'Server temporarily unavailable',
    suggestion: 'The backend may be restarting. Wait a moment and try again.',
    Icon: WifiOff,
  },
  NETWORK_ERROR: {
    title: 'Connection error',
    suggestion: 'Check your internet connection and verify the backend server is reachable.',
    Icon: WifiOff,
  },
  SSRF_BLOCKED: {
    title: 'Restricted address blocked',
    suggestion: 'Localhost, private, and internal network addresses are not permitted.',
    Icon: ShieldAlert,
  },
};

export function ErrorState({ code = 'INTERNAL_ERROR', message, onRetry, onDismiss }: ErrorStateProps) {
  const entry = ERROR_CATALOG[code] || {
    title: 'Something went wrong',
    suggestion: 'Please check the link and try again.',
    Icon: AlertTriangle,
  };
  const { Icon } = entry;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      role="alert"
      className="rounded-3xl border border-rose-500/25 bg-rose-500/5 p-5 dark:bg-rose-500/10"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-ink">{entry.title}</h3>
          {message && <p className="mt-1 text-sm text-ink-muted">{message}</p>}
          <p className="mt-2 text-xs text-ink-muted">{entry.suggestion}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onRetry && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onRetry}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-500 px-4 text-xs font-semibold text-white shadow-sm hover:bg-rose-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Try Again
              </motion.button>
            )}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[44px] rounded-xl px-3 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
