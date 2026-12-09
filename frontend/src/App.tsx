import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { APP_CONFIG } from './config/app';
import { api } from './lib/api';
import { useSettingsStore } from './stores/useSettingsStore';
import { BottomNav } from './components/BottomNav';
import { ColdStartBanner } from './components/ColdStartBanner';
import { Header } from './components/Header';
import { QueueSheet } from './components/QueueSheet';
import { ToastContainer } from './components/Toast';

const HomePage = lazy(() => import('./pages/HomePage'));
const QueuePage = lazy(() => import('./pages/QueuePage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const OfflinePage = lazy(() => import('./pages/OfflinePage'));

function PageFallback() {
  return (
    <div className="mx-auto max-w-[480px] space-y-4">
      <div className="h-12 w-full rounded-control skeleton-shimmer" />
      <div className="h-48 w-full rounded-card skeleton-shimmer" />
    </div>
  );
}

export function App() {
  const theme = useSettingsStore((s) => s.theme);
  const [backendReady, setBackendReady] = useState(false);
  const [showColdStart, setShowColdStart] = useState(false);
  const [offline, setOffline] = useState(false);

  // Sync dark/light/system theme to <html> and <meta name="theme-color">
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      root.classList.toggle('dark', dark);
      root.setAttribute('data-theme', dark ? 'dark' : 'light');
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', dark ? '#0F0F11' : '#FAF8F5');
      }
    };

    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const pingHealth = useCallback(async () => {
    const slowTimer = window.setTimeout(() => {
      setShowColdStart(true);
    }, APP_CONFIG.coldStartBannerDelayMs);

    try {
      await api.health(15000);
      setBackendReady(true);
      setShowColdStart(false);
      setOffline(false);
    } catch {
      setOffline(true);
      setShowColdStart(true);
    } finally {
      window.clearTimeout(slowTimer);
    }
  }, []);

  useEffect(() => {
    void pingHealth();
  }, [pingHealth]);

  useEffect(() => {
    if (backendReady) return;
    const timer = window.setInterval(() => {
      void pingHealth();
    }, APP_CONFIG.healthRetryIntervalMs);
    return () => window.clearInterval(timer);
  }, [backendReady, pingHealth]);

  return (
    <BrowserRouter>
      <div className="min-h-dvh-safe flex flex-col bg-bg text-ink">
        <Header />
        <ToastContainer />

        <main className="pb-safe-nav flex-1 px-4 pt-6 lg:pb-14 lg:pt-8">
          <div className="mx-auto max-w-[1100px]">
            <ColdStartBanner
              visible={showColdStart && !backendReady}
              offline={offline}
              onRetry={() => void pingHealth()}
            />
          </div>

          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<HomePage backendReady={backendReady} />} />
              <Route path="/share" element={<HomePage backendReady={backendReady} />} />
              <Route path="/queue" element={<QueuePage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/legal" element={<LegalPage />} />
              <Route path="/offline" element={<OfflinePage />} />
            </Routes>
          </Suspense>
        </main>

        <QueueSheet />
        <BottomNav />
      </div>
    </BrowserRouter>
  );
}

export default App;
