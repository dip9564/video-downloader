import { useState } from 'react';
import { motion } from 'framer-motion';
import { Archive, CheckSquare, Download, ListVideo, Square } from 'lucide-react';
import { useI18n } from '../i18n';
import { formatDuration } from '../lib/utils';
import type { BatchDownloadRequestPayload, InfoResponse } from '../types/api';

interface PlaylistSelectorProps {
  info: InfoResponse;
  submitting: boolean;
  onDownloadBatch: (payload: BatchDownloadRequestPayload) => void;
}

export function PlaylistSelector({ info, submitting, onDownloadBatch }: PlaylistSelectorProps) {
  const { t } = useI18n();
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    info.playlist_entries.map((e) => e.id),
  );
  const [kind, setKind] = useState<'video' | 'audio'>('video');
  const [height, setHeight] = useState<number>(720);
  const [asZip, setAsZip] = useState<boolean>(false);

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAll = () => setSelectedIds(info.playlist_entries.map((e) => e.id));
  const selectNone = () => setSelectedIds([]);

  const handleStart = () => {
    const items = info.playlist_entries
      .filter((e) => selectedIds.includes(e.id))
      .map((e) => ({ url: e.url, title: e.title }));
    if (items.length === 0) return;

    onDownloadBatch({
      items,
      kind,
      height: kind === 'video' ? height : undefined,
      ext: kind === 'video' ? 'mp4' : 'mp3',
      audio_bitrate: kind === 'audio' ? 192 : undefined,
      as_zip: asZip,
      playlist_title: info.title,
    });
  };

  return (
    <div className="surface-card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListVideo className="h-5 w-5 text-accent" />
          <span className="text-sm font-semibold text-ink">{t('playlist.badge')}</span>
          <span className="rounded-chip bg-accent-tint px-2 py-0.5 text-xs font-semibold text-accent tabular-nums">
            {info.playlist_entries.length}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="min-h-[40px] rounded-chip bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors duration-150 hover:bg-border"
          >
            {t('playlist.selectAll')}
          </button>
          <button
            type="button"
            onClick={selectNone}
            className="min-h-[40px] rounded-chip px-3 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            {t('playlist.selectNone')}
          </button>
        </div>
      </div>

      {info.playlist_count > info.playlist_entries.length && (
        <p className="text-xs text-ink-3">
          {t('playlist.showingCap', {
            count: info.playlist_entries.length,
            total: info.playlist_count,
          })}
        </p>
      )}

      <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-control border border-border">
        {info.playlist_entries.map((entry) => {
          const checked = selectedIds.includes(entry.id);
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => toggle(entry.id)}
              className={`flex min-h-[52px] w-full items-center gap-3 px-3 py-2.5 text-left transition-colors duration-150 ${
                checked ? 'bg-accent-tint' : 'hover:bg-surface-2'
              }`}
            >
              {checked ? (
                <CheckSquare className="h-5 w-5 shrink-0 text-accent" />
              ) : (
                <Square className="h-5 w-5 shrink-0 text-ink-3" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">
                  {entry.index}. {entry.title}
                </p>
                {entry.duration && (
                  <p className="text-xs text-ink-3 tabular-nums">
                    {formatDuration(entry.duration)}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as 'video' | 'audio')}
          aria-label="Playlist format"
          className="min-h-[44px] rounded-control border border-border bg-surface-2 px-3 text-xs font-semibold text-ink focus:border-accent focus:outline-none"
        >
          <option value="video">Video (MP4)</option>
          <option value="audio">Audio (MP3 192kbps)</option>
        </select>

        {kind === 'video' ? (
          <select
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
            aria-label="Playlist resolution"
            className="min-h-[44px] rounded-control border border-border bg-surface-2 px-3 text-xs font-semibold text-ink focus:border-accent focus:outline-none"
          >
            <option value={1080}>1080p HD</option>
            <option value={720}>720p HD</option>
            <option value={480}>480p</option>
            <option value={360}>360p</option>
          </select>
        ) : (
          <div className="flex items-center justify-center rounded-control border border-border bg-surface-2 text-xs font-medium text-ink-2">
            MP3 · 192 kbps
          </div>
        )}
      </div>

      <div className="flex min-h-[44px] items-center justify-between border-t border-border pt-3">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
          <Archive className="h-4 w-4 text-ink-2" />
          {t('playlist.asZip')}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={asZip}
          aria-label={t('playlist.asZip')}
          onClick={() => setAsZip((v) => !v)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
            asZip ? 'bg-accent' : 'bg-border-strong'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-surface transition-transform duration-150 ${
              asZip ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        disabled={submitting || selectedIds.length === 0}
        onClick={handleStart}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-control bg-accent px-5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-3"
      >
        <Download className="h-4 w-4" />
        <span className="tabular-nums">
          {t('playlist.downloadSelected', { count: selectedIds.length })}
        </span>
      </motion.button>
    </div>
  );
}
