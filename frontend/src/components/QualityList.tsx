import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Download, Loader2, Scissors } from 'lucide-react';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../i18n';
import { formatBytes, formatDuration } from '../lib/utils';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { DownloadRequestPayload, InfoResponse } from '../types/api';
import { FormatTabs, type PickerTab } from './FormatTabs';

interface QualityListProps {
  info: InfoResponse;
  submitting: boolean;
  onDownload: (payload: DownloadRequestPayload, formatLabel: string) => void;
}

export function QualityList({ info, submitting, onDownload }: QualityListProps) {
  const { t } = useI18n();
  const { defaultQuality, defaultFormat } = useSettingsStore();

  const initialTab: PickerTab =
    defaultFormat === 'mp3' || defaultFormat === 'm4a' || defaultFormat === 'opus'
      ? 'audio'
      : 'video';

  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [videoExt, setVideoExt] = useState<'mp4' | 'webm'>(
    defaultFormat === 'webm' ? 'webm' : 'mp4',
  );
  const [selectedHeight, setSelectedHeight] = useState<number>(defaultQuality);
  const [selectedFormatId, setSelectedFormatId] = useState<string | undefined>(undefined);

  const [audioExt, setAudioExt] = useState<'mp3' | 'm4a' | 'opus'>(
    defaultFormat === 'm4a' || defaultFormat === 'opus' ? defaultFormat : 'mp3',
  );
  const [audioBitrate, setAudioBitrate] = useState<128 | 192 | 320>(192);

  const maxDuration = Math.max(1, Math.floor(info.duration || 60));
  const [trimEnabled, setTrimEnabled] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(Math.min(maxDuration, 30));

  useEffect(() => {
    setTrimStart(0);
    setTrimEnd(Math.min(maxDuration, 30));
  }, [info, maxDuration]);

  const activeFormats = useMemo(() => {
    const list = videoExt === 'webm' ? info.webm_formats : info.video_formats;
    return list.length > 0 ? list : info.video_formats;
  }, [info.video_formats, info.webm_formats, videoExt]);

  useEffect(() => {
    if (activeFormats.length === 0) return;
    const preferred =
      activeFormats.find((f) => f.height === defaultQuality) ||
      activeFormats.find((f) => f.height <= defaultQuality) ||
      activeFormats[0];
    if (preferred) {
      setSelectedHeight(preferred.height);
      setSelectedFormatId(preferred.format_id);
    }
  }, [activeFormats, defaultQuality]);

  const handleStart = () => {
    const common = {
      url: info.url,
      duration_hint: info.duration ?? undefined,
      title_hint: info.title,
      thumbnail_hint: info.thumbnail || undefined,
    };

    const trimFields =
      trimEnabled && (tab === 'video' || tab === 'audio' || tab === 'gif')
        ? {
            trim_start: trimStart,
            trim_end: Math.max(trimStart + 1, trimEnd),
          }
        : {};

    if (tab === 'video') {
      onDownload(
        {
          ...common,
          kind: 'video',
          format_id: selectedFormatId,
          height: selectedHeight,
          ext: videoExt,
          ...trimFields,
        },
        `${selectedHeight}p ${videoExt.toUpperCase()}`,
      );
    } else if (tab === 'audio') {
      onDownload(
        {
          ...common,
          kind: 'audio',
          ext: audioExt,
          audio_bitrate: audioBitrate,
          ...trimFields,
        },
        `${audioExt.toUpperCase()} ${audioBitrate}kbps`,
      );
    } else if (tab === 'thumbnail') {
      onDownload(
        {
          ...common,
          kind: 'thumbnail',
          ext: 'jpg',
        },
        'Thumbnail JPG',
      );
    } else {
      const start = trimEnabled ? trimStart : 0;
      const end = trimEnabled
        ? Math.min(trimEnd, start + APP_CONFIG.maxGifDurationSeconds)
        : Math.min(maxDuration, APP_CONFIG.maxGifDurationSeconds);
      onDownload(
        {
          ...common,
          kind: 'gif',
          ext: 'gif',
          trim_start: start,
          trim_end: Math.max(start + 1, end),
        },
        'Animated GIF',
      );
    }
  };

  const canDownload = !submitting;

  return (
    <div className="glass-card space-y-4 rounded-3xl p-4 shadow-soft">
      <FormatTabs active={tab} onChange={setTab} />

      {tab === 'video' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">{t('picker.container')}</span>
            <div className="inline-flex rounded-xl bg-surface-muted p-1">
              {(['mp4', 'webm'] as const).map((ext) => (
                <button
                  key={ext}
                  type="button"
                  onClick={() => setVideoExt(ext)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold uppercase transition ${
                    videoExt === ext ? 'bg-surface-elevated text-ink shadow-sm' : 'text-ink-muted'
                  }`}
                >
                  {ext}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeFormats.map((fmt) => {
              const selected = fmt.format_id === selectedFormatId && fmt.height === selectedHeight;
              return (
                <button
                  key={`${fmt.format_id}-${fmt.height}`}
                  type="button"
                  onClick={() => {
                    setSelectedHeight(fmt.height);
                    setSelectedFormatId(fmt.format_id);
                  }}
                  className={`flex min-h-[50px] items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-500/10 text-ink'
                      : 'border-slate-200/80 bg-surface-elevated/60 text-ink hover:bg-surface-muted dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-indigo-500 bg-indigo-500 text-white'
                          : 'border-slate-300 dark:border-zinc-600'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{fmt.label}</p>
                      <p className="text-[11px] uppercase text-ink-muted">
                        {videoExt} {fmt.fps ? `• ${Math.round(fmt.fps)}fps` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-surface-muted px-2 py-1 text-[11px] font-medium text-ink-muted tabular-nums">
                    {formatBytes(fmt.filesize_approx)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'audio' && (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-ink-muted">{t('picker.container')}</p>
            <div className="grid grid-cols-3 gap-2">
              {(['mp3', 'm4a', 'opus'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setAudioExt(fmt)}
                  className={`min-h-[44px] rounded-2xl border text-xs font-bold uppercase transition ${
                    audioExt === fmt
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                      : 'border-slate-200/80 bg-surface-elevated/60 text-ink dark:border-zinc-800'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-ink-muted">{t('picker.bitrate')}</p>
            <div className="grid grid-cols-3 gap-2">
              {([128, 192, 320] as const).map((kbps) => (
                <button
                  key={kbps}
                  type="button"
                  onClick={() => setAudioBitrate(kbps)}
                  className={`min-h-[44px] rounded-2xl border text-xs font-semibold tabular-nums transition ${
                    audioBitrate === kbps
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                      : 'border-slate-200/80 bg-surface-elevated/60 text-ink dark:border-zinc-800'
                  }`}
                >
                  {kbps} kbps
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'thumbnail' && (
        <p className="rounded-2xl bg-surface-muted p-4 text-sm text-ink-muted">
          {t('picker.thumbHint')}
        </p>
      )}

      {tab === 'gif' && (
        <p className="rounded-2xl bg-surface-muted p-4 text-sm text-ink-muted">
          {t('picker.gifHint')}
        </p>
      )}

      {(tab === 'video' || tab === 'audio' || tab === 'gif') && info.duration && info.duration > 2 && (
        <div className="rounded-2xl border border-slate-200/70 bg-surface-muted/50 p-3.5 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setTrimEnabled((v) => !v)}
            className="flex min-h-[36px] w-full items-center justify-between text-xs font-semibold text-ink"
          >
            <span className="inline-flex items-center gap-2">
              <Scissors className="h-4 w-4 text-indigo-500" />
              {t('picker.trimTitle')}
            </span>
            <span className="text-indigo-500">{trimEnabled ? 'On' : 'Off'}</span>
          </button>

          {trimEnabled && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 flex justify-between text-[11px] font-medium text-ink-muted">
                    <span>{t('picker.startTime')}</span>
                    <span className="tabular-nums">{formatDuration(trimStart)}</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, trimEnd - 1)}
                    value={trimStart}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(Number(e.target.value) || 0, trimEnd - 1));
                      setTrimStart(val);
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-slate-200/80 bg-surface-elevated px-3 text-sm tabular-nums text-ink dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="mb-1 flex justify-between text-[11px] font-medium text-ink-muted">
                    <span>{t('picker.endTime')}</span>
                    <span className="tabular-nums">{formatDuration(trimEnd)}</span>
                  </label>
                  <input
                    type="number"
                    min={trimStart + 1}
                    max={maxDuration}
                    value={trimEnd}
                    onChange={(e) => {
                      const val = Math.min(maxDuration, Math.max(Number(e.target.value) || 1, trimStart + 1));
                      setTrimEnd(val);
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-slate-200/80 bg-surface-elevated px-3 text-sm tabular-nums text-ink dark:border-zinc-700"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <input
                  type="range"
                  aria-label="Trim start seconds"
                  min={0}
                  max={Math.max(0, trimEnd - 1)}
                  value={trimStart}
                  onChange={(e) => setTrimStart(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
                <input
                  type="range"
                  aria-label="Trim end seconds"
                  min={trimStart + 1}
                  max={maxDuration}
                  value={trimEnd}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>
          )}
        </div>
      )}

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        disabled={!canDownload}
        onClick={handleStart}
        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl brand-gradient px-5 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t('picker.downloadingBtn')}</span>
          </>
        ) : (
          <>
            <Download className="h-4 w-4" />
            <span>{t('picker.downloadBtn')}</span>
          </>
        )}
      </motion.button>
    </div>
  );
}
