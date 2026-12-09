import { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useSettingsStore } from '../stores/useSettingsStore';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const { t } = useI18n();
  const { installDismissed, dismissInstall } = useSettingsStore();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosHint, setIsIosHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || installDismissed) return;

    const ua = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua)) {
      setIsIosHint(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [installDismissed]);

  if (installDismissed || (!deferredPrompt && !isIosHint)) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      dismissInstall();
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="surface-card mb-4 flex items-center gap-3 p-3.5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-accent-tint text-accent">
        <Smartphone className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink">{t('install.title')}</p>
        <p className="text-xs text-ink-3">
          {deferredPrompt ? t('install.body') : t('install.iosHint')}
        </p>
      </div>
      {deferredPrompt && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-chip bg-accent px-3 text-xs font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
        >
          <Download className="h-3.5 w-3.5" />
          {t('install.button')}
        </button>
      )}
      <button
        type="button"
        onClick={dismissInstall}
        aria-label="Dismiss install hint"
        className="flex h-11 w-11 items-center justify-center rounded-chip text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
