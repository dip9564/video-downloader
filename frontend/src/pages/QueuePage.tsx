import { useI18n } from '../i18n';
import { useJobsStore } from '../stores/useJobsStore';
import { EmptyState } from '../components/EmptyState';
import { ProgressCard } from '../components/ProgressCard';

export default function QueuePage() {
  const { t } = useI18n();
  const { order, jobs } = useJobsStore();

  return (
    <div className="mx-auto max-w-[480px] space-y-4 lg:max-w-2xl">
      <h1 className="text-xl font-bold text-ink">{t('queue.title')}</h1>
      {order.length === 0 ? (
        <EmptyState
          variant="queue"
          title={t('queue.emptyTitle')}
          description={t('queue.emptyBody')}
        />
      ) : (
        <div className="space-y-3">
          {order.map((id) => {
            const job = jobs[id];
            if (!job) return null;
            return <ProgressCard key={id} job={job} />;
          })}
        </div>
      )}
    </div>
  );
}
