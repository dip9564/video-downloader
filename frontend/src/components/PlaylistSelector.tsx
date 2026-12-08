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
    <div className="glass-card space-y-4 rounded-3xl p-4 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListVideo className="h-5 w-5 text-indigo-500" />
          <span className="text-sm font-bold text-ink">{t('playlist.badge')}</span>
          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-500 tabular-nums">
            {info.playlist_entries.length}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="min-h-[36px] rounded-xl bg-surface-muted px-3 text-xs font-semibold text-ink hover:bg-slate-200 dark:hover:bg-zinc-700"
          >
            {t('playlist.selectAll')}
          </button>
          <button
            type="button"
            onClick={selectNone}
            className="min-h-[36px] rounded-xl bg-surface-muted px-3 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            {t('playlist.selectNone')}
          </button>
        </div>
      </div>

      {info.playlist_count > info.playlist_entries.length && (
        <p className="text-xs text-ink-muted">
          {t('playlist.showingCap', {
            count: info.playlist_entries.length,
            total: info.playlist_count,
          })}
        </p>
      )}

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {info.playlist_entries.map((entry) => {
          const checked = selectedIds.includes(entry.id);
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => toggle(entry.id)}
              className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                checked
                  ? 'border-indigo-500/50 bg-indigo-500/10'
                  : 'border-slate-200/80 bg-surface-elevated/60 dark:border-zinc-800'
              }`}
            >
              {checked ? (
                <CheckSquare className="h-5 w-5 shrink-0 text-indigo-500" />
              ) : (
                <Square className="h-5 w-5 shrink-0 text-ink-muted" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">
                  {entry.index}. {entry.title}
                </p>
                {entry.duration && (
                  <p className="text-[11px] text-ink-muted tabular-nums">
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
          className="min-h-[44px] rounded-2xl border border-slate-200/80 bg-surface-elevated px-3 text-xs font-semibold text-ink dark:border-zinc-800"
        >
          <option value="video">Video (MP4)</option>
          <option value="audio">Audio (MP3 192kbps)</option>
        </select>

        {kind === 'video' ? (
          <select
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
            aria-label="Playlist resolution"
            className="min-h-[44px] rounded-2xl border border-slate-200/80 bg-surface-elevated px-3 text-xs font-semibold text-ink dark:border-zinc-800"
          >
            <option value={1080}>1080p HD</option>
            <option value={720}>720p HD</option>
            <option value={480}>480p</option>
            <option value={360}>360p</option>
          </select>
        ) : (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200/80 bg-surface-muted/60 text-xs font-semibold text-ink-muted dark:border-zinc-800">
            MP3 • 192 kbps
          </div>
        )}
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl bg-surface-muted/60 px-3.5 py-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
          <Archive className="h-4 w-4 text-indigo-500" />
          {t('playlist.asZip')}
        </span>
        <input
          type="checkbox"
          checked={asZip}
          onChange={(e) => setAsZip(e.target.checked)}
          className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
      </label>

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        disabled={submitting || selectedIds.length === 0}
        onClick={handleStart}
        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl brand-gradient px-5 text-sm font-bold text-white shadow-lg disabled:opacity-50"
      >
        <Download className="h-4 w-4" />
        {t('playlist.downloadSelected', { count: selectedIds.length })}
      </motion.button>
    </div>
  );
}
