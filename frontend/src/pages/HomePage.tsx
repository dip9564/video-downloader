import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Film, Globe, Music, Shield, Tv, Video } from 'lucide-react';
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
        className={`mx-auto w-full ${
          hasRightPane ? 'max-w-[540px] lg:max-w-[1100px]' : 'max-w-[540px]'
        }`}
      >
        <InstallPrompt />

        <div
          className={
            hasRightPane
              ? 'grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8'
              : 'space-y-6'
          }
        >
          {/* Left / Main column */}
          <div className={hasRightPane ? 'space-y-5 lg:col-span-6' : 'space-y-6'}>
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative overflow-hidden rounded-card py-3"
            >
              <div
                aria-hidden="true"
                className="hero-dot-grid pointer-events-none absolute inset-0 -z-10 text-ink"
              />
              <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[44px]">
                {t('app.headlinePre')}
                <span className="relative inline-block">
                  <span>{t('app.headlineWord')}</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 120 12"
                    preserveAspectRatio="none"
                    className="absolute -bottom-1 left-0 h-2.5 w-full text-accent"
                    fill="none"
                  >
                    <path
                      d="M2 8.5C32 3.5 84 2.5 118 7.5"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="mt-3 text-base text-ink-2">{t('app.tagline')}</p>
            </motion.section>

            <div className="space-y-2.5">
              <UrlInput
                value={url}
                onChange={setUrl}
                onSubmit={(val) => void handleFetch(val)}
                loading={loadingInfo}
                disabled={!backendReady}
              />

              <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3">
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>{t('app.legalNotice')}</span>
                <Link
                  to="/legal"
                  className="underline decoration-border-strong underline-offset-2 transition-colors hover:text-accent"
                >
                  {t('legal.terms')}
                </Link>
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ink-3">
                <span className="inline-flex items-center gap-1.5">
                  <Video className="h-3.5 w-3.5" />
                  <Film className="h-3.5 w-3.5" />
                  <Tv className="h-3.5 w-3.5" />
                  <Music className="h-3.5 w-3.5" />
                  <Globe className="h-3.5 w-3.5" />
                </span>
                <span>Works with YouTube, Instagram, Vimeo, Reddit, X and more</span>
              </div>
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
              title={`Ready in ${APP_CONFIG.name}`}
              description="Paste any supported video or playlist URL above to inspect formats and download."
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
