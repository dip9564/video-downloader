import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Shield } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../i18n';
import { api, ApiClientError } from '../lib/api';
import { extractFirstUrl, isValidMediaUrl } from '../lib/utils';
import { useJobsStore } from '../stores/useJobsStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type {
  BatchDownloadRequestPayload,
  DownloadRequestPayload,
  InfoResponse,
} from '../types/api';
import { ConsentModal } from '../components/ConsentModal';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { InstallPrompt } from '../components/InstallPrompt';
import { PlaylistSelector } from '../components/PlaylistSelector';
import { PreviewCard, PreviewCardSkeleton } from '../components/PreviewCard';
import { ProgressCard } from '../components/ProgressCard';
import { QualityList } from '../components/QualityList';
import { UrlInput } from '../components/UrlInput';

interface HomePageProps {
  backendReady: boolean;
}

export default function HomePage({ backendReady }: HomePageProps) {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const { consentAccepted, acceptConsent } = useSettingsStore();
  const { jobs, activeJobId, enqueueDownload, enqueueBatch } = useJobsStore();

  const [url, setUrl] = useState('');
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [info, setInfo] = useState<InfoResponse | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);

  const handleFetch = useCallback(async (targetUrl: string) => {
    setLoadingInfo(true);
    setError(null);
    setInfo(null);
    try {
      const data = await api.fetchInfo(targetUrl);
      setInfo(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ code: 'NETWORK_ERROR', message: 'Failed to inspect URL.' });
      }
    } finally {
      setLoadingInfo(false);
    }
  }, []);

  // Support PWA share_target (/share?url=...&text=...) and ?url= query param
  useEffect(() => {
    if (!backendReady) return;
    const rawUrl = searchParams.get('url') || searchParams.get('text') || '';
    const extracted = extractFirstUrl(rawUrl) || (isValidMediaUrl(rawUrl) ? rawUrl : null);
    if (extracted) {
      setUrl(extracted);
      void handleFetch(extracted);
      setSearchParams({}, { replace: true });
    }
  }, [backendReady, searchParams, setSearchParams, handleFetch]);

  const runWithConsent = (action: () => Promise<void>) => {
    if (consentAccepted) {
      void action();
      return;
    }
    setPendingAction(() => action);
    setConsentOpen(true);
  };

  const handleStartSingle = (payload: DownloadRequestPayload, formatLabel: string) => {
    runWithConsent(async () => {
      setSubmitting(true);
      setError(null);
      try {
        await enqueueDownload(payload, formatLabel);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError({ code: err.code, message: err.message });
        } else {
          setError({ code: 'DOWNLOAD_FAILED', message: 'Could not start download.' });
        }
      } finally {
        setSubmitting(false);
      }
    });
  };

  const handleStartBatch = (payload: BatchDownloadRequestPayload) => {
    runWithConsent(async () => {
      setSubmitting(true);
      setError(null);
      try {
        await enqueueBatch(payload);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError({ code: err.code, message: err.message });
        } else {
          setError({ code: 'DOWNLOAD_FAILED', message: 'Could not start batch download.' });
        }
      } finally {
        setSubmitting(false);
      }
    });
  };

  const activeJob = activeJobId ? jobs[activeJobId] : null;
  const hasRightPane = Boolean(loadingInfo || info || error || activeJob);

  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="hero-aura pointer-events-none absolute -top-20 left-1/2 -z-10 h-72 w-72 -translate-x-1/2 rounded-full bg-gradient-to-tr from-violet-500/20 via-indigo-500/20 to-cyan-400/20 blur-3xl sm:h-96 sm:w-96"
      />

      <div
        className={`mx-auto w-full ${
          hasRightPane ? 'max-w-[480px] lg:max-w-5xl' : 'max-w-[480px]'
        }`}
      >
        <InstallPrompt />

        <div
          className={
            hasRightPane
              ? 'grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start'
              : 'space-y-6'
          }
        >
          {/* Left / Main column */}
          <div className={hasRightPane ? 'space-y-5 lg:col-span-6' : 'space-y-5'}>
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="pt-2 text-center lg:text-left"
            >
              <span className="inline-flex items-center rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-500">
                {APP_CONFIG.name} • HD / Audio / GIF / ZIP
              </span>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                Save media <span className="brand-gradient-text">effortlessly.</span>
              </h1>
              <p className="mt-2 text-sm text-ink-muted">{t('app.tagline')}</p>
            </motion.section>

            <div>
              <UrlInput
                value={url}
                onChange={setUrl}
                onSubmit={(val) => void handleFetch(val)}
                loading={loadingInfo}
                disabled={!backendReady}
              />
              <p className="mt-2 flex items-center justify-center gap-1.5 px-1 text-[11px] text-ink-muted lg:justify-start">
                <Shield className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <span>{t('app.legalNotice')}</span>
                <Link to="/legal" className="underline hover:text-ink">
                  {t('legal.terms')}
                </Link>
              </p>
            </div>

            {loadingInfo && <PreviewCardSkeleton />}
            {!loadingInfo && info && <PreviewCard info={info} />}
            {activeJob && <ProgressCard job={activeJob} />}
          </div>

          {/* Right / Picker column */}
          {hasRightPane ? (
            <div className="space-y-5 lg:col-span-6">
              {error && (
                <ErrorState
                  code={error.code}
                  message={error.message}
                  onRetry={isValidMediaUrl(url) ? () => void handleFetch(url) : undefined}
                  onDismiss={() => setError(null)}
                />
              )}

              {!loadingInfo && info && !info.is_playlist && (
                <QualityList
                  info={info}
                  submitting={submitting}
                  onDownload={handleStartSingle}
                />
              )}

              {!loadingInfo && info && info.is_playlist && (
                <PlaylistSelector
                  info={info}
                  submitting={submitting}
                  onDownloadBatch={handleStartBatch}
                />
              )}
            </div>
          ) : (
            <EmptyState
              variant="home"
              title="Ready when you are"
              description="Paste any supported video or playlist URL above to inspect formats and start downloading."
            />
          )}
        </div>
      </div>

      <ConsentModal
        open={consentOpen}
        onCancel={() => {
          setConsentOpen(false);
          setPendingAction(null);
        }}
        onAccept={() => {
          acceptConsent();
          setConsentOpen(false);
          const fn = pendingAction;
          setPendingAction(null);
          if (fn) void fn();
        }}
      />
    </div>
  );
}
