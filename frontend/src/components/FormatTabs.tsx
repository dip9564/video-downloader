import { Film, Image, Music, Sparkles } from 'lucide-react';
import { useI18n } from '../i18n';

export type PickerTab = 'video' | 'audio' | 'thumbnail' | 'gif';

interface FormatTabsProps {
  active: PickerTab;
  onChange: (tab: PickerTab) => void;
}

export function FormatTabs({ active, onChange }: FormatTabsProps) {
  const { t } = useI18n();

  const tabs: { id: PickerTab; label: string; Icon: typeof Film }[] = [
    { id: 'video', label: t('tabs.video'), Icon: Film },
    { id: 'audio', label: t('tabs.audio'), Icon: Music },
    { id: 'thumbnail', label: t('tabs.thumbnail'), Icon: Image },
    { id: 'gif', label: t('tabs.gif'), Icon: Sparkles },
  ];

  return (
    <div
      role="tablist"
      aria-label="Media format type"
      className="flex gap-1.5 overflow-x-auto rounded-2xl bg-surface-muted p-1.5"
    >
      {tabs.map(({ id, label, Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(id)}
            className={`relative flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition ${
              isActive
                ? 'brand-gradient text-white shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
