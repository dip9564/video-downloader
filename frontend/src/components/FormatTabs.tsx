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
      className="flex gap-1 overflow-x-auto rounded-control bg-surface-2 p-1"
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
            className={`relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-chip px-3 text-xs font-semibold transition-colors duration-150 ${
              isActive
                ? 'bg-surface text-ink'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-accent' : ''}`} />
            <span>{label}</span>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[2px] bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
