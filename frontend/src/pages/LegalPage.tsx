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
    <div className="mx-auto max-w-[480px] space-y-5 lg:max-w-2xl">
      <div className="flex gap-1.5 rounded-2xl bg-surface-muted p-1.5">
        {(
          [
            { id: 'terms', label: t('legal.terms') },
            { id: 'privacy', label: t('legal.privacy') },
            { id: 'dmca', label: t('legal.dmca') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setParams({ tab: tab.id })}
            className={`min-h-[42px] flex-1 rounded-xl px-3 text-xs font-semibold transition ${
              activeTab === tab.id ? 'brand-gradient text-white shadow-sm' : 'text-ink-muted'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'terms' && (
        <article className="glass-card space-y-3 rounded-3xl p-5 text-sm leading-relaxed text-ink-muted shadow-soft">
          <h1 className="text-lg font-bold text-ink">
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
        <article className="glass-card space-y-3 rounded-3xl p-5 text-sm leading-relaxed text-ink-muted shadow-soft">
          <h1 className="text-lg font-bold text-ink">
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
        <div className="glass-card rounded-3xl p-5 shadow-soft">
          <h1 className="text-lg font-bold text-ink">{t('legal.dmca')}</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Submit a takedown or abuse notice below. Reports are logged in our database for review.
          </p>

          {reportId ? (
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-emerald-500/10 p-4 text-sm text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('legal.reportSent')}</p>
                <p className="mt-1 font-mono text-xs">{reportId}</p>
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
                className="min-h-[44px] w-full rounded-2xl border border-slate-200/80 bg-surface-elevated px-3.5 text-sm text-ink dark:border-zinc-800"
              />
              <input
                required
                type="email"
                placeholder="Contact email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200/80 bg-surface-elevated px-3.5 text-sm text-ink dark:border-zinc-800"
              />
              <input
                required
                type="url"
                placeholder="Reported URL (https://...)"
                value={infringingUrl}
                onChange={(e) => setInfringingUrl(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-slate-200/80 bg-surface-elevated px-3.5 text-sm text-ink dark:border-zinc-800"
              />
              <textarea
                required
                minLength={10}
                rows={4}
                placeholder="Describe the copyrighted work and your ownership or authority..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl border border-slate-200/80 bg-surface-elevated p-3.5 text-sm text-ink dark:border-zinc-800"
              />
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  required
                  checked={sworn}
                  onChange={(e) => setSworn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  I have a good-faith belief that the reported use is not authorized by the rights
                  owner, and the information in this notice is accurate.
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl brand-gradient px-4 text-sm font-bold text-white disabled:opacity-50"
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
