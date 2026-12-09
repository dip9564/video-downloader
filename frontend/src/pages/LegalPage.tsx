import { type FormEvent, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { useToastStore } from '../stores/useToastStore';

type LegalTab = 'terms' | 'privacy' | 'dmca';

export default function LegalPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const pushToast = useToastStore((s) => s.push);
  const activeTab = (params.get('tab') as LegalTab) || 'terms';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [infringingUrl, setInfringingUrl] = useState('');
  const [description, setDescription] = useState('');
  const [sworn, setSworn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.submitReport({
        name,
        email,
        infringing_url: infringingUrl,
        original_work_description: description,
        sworn_statement: sworn,
      });
      setReportId(res.report_id);
      pushToast('Report submitted successfully.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[540px] space-y-5 lg:max-w-2xl">
      <div className="flex gap-1 rounded-control bg-surface-2 p-1">
        {(
          [
            { id: 'terms', label: t('legal.terms') },
            { id: 'privacy', label: t('legal.privacy') },
            { id: 'dmca', label: t('legal.dmca') },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setParams({ tab: tab.id })}
              className={`relative min-h-[44px] flex-1 rounded-chip px-3 text-xs font-semibold transition-colors duration-150 ${
                active ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <span>{tab.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[2px] bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'terms' && (
        <article className="surface-card space-y-3 p-5 text-sm leading-relaxed text-ink-2">
          <h1 className="font-display text-xl font-bold text-ink">
            {APP_CONFIG.name} — {t('legal.terms')}
          </h1>
          <p>
            By using {APP_CONFIG.name}, you agree that you are solely responsible for the URLs you
            process and the files you download. You may only download content that you own, created,
            is in the public domain, or for which you have explicit permission from the copyright
            owner.
          </p>
          <p>
            DRM-protected streams, private/authenticated media, and live broadcasts are blocked.
            Automated scraping or excessive traffic that degrades service availability is
            prohibited.
          </p>
        </article>
      )}

      {activeTab === 'privacy' && (
        <article className="surface-card space-y-3 p-5 text-sm leading-relaxed text-ink-2">
          <h1 className="font-display text-xl font-bold text-ink">
            {APP_CONFIG.name} — {t('legal.privacy')}
          </h1>
          <p>
            Download history and preferences (theme, language, default quality) are stored locally
            in your browser via localStorage.
          </p>
          <p>
            Temporary media files processed by the backend are automatically deleted after the
            configured TTL (default 30 minutes). No user accounts or third-party tracking cookies
            are used.
          </p>
        </article>
      )}

      {activeTab === 'dmca' && (
        <div className="surface-card p-5">
          <h1 className="font-display text-xl font-bold text-ink">{t('legal.dmca')}</h1>
          <p className="mt-1 text-xs text-ink-3">
            Submit a takedown or abuse notice below. Reports are logged in our database for review.
          </p>

          {reportId ? (
            <div className="mt-4 flex items-start gap-3 border-l-[3px] border-l-success bg-surface-2 p-4 text-sm text-success">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('legal.reportSent')}</p>
                <p className="mt-1 font-mono text-xs text-ink-2">{reportId}</p>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
              <input
                required
                minLength={2}
                placeholder="Your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <input
                required
                type="email"
                placeholder="Contact email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <input
                required
                type="url"
                placeholder="Reported URL (https://...)"
                value={infringingUrl}
                onChange={(e) => setInfringingUrl(e.target.value)}
                className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <textarea
                required
                minLength={10}
                rows={4}
                placeholder="Describe the copyrighted work and your ownership or authority..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-2 p-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 text-xs text-ink-2">
                <input
                  type="checkbox"
                  required
                  checked={sworn}
                  onChange={(e) => setSworn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border-strong accent-[var(--accent)]"
                />
                <span>
                  I have a good-faith belief that the reported use is not authorized by the rights
                  owner, and the information in this notice is accurate.
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-control bg-accent px-4 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:bg-surface-2 disabled:text-ink-3"
              >
                <Send className="h-4 w-4" />
                {t('legal.submitReport')}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
