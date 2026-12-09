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

  const selectedVideoFormat = useMemo(
    () =>
      activeFormats.find(
        (f) => f.format_id === selectedFormatId && f.height === selectedHeight,
      ) || activeFormats[0],
    [activeFormats, selectedFormatId, selectedHeight],
  );

  const selectedSizeText = useMemo(() => {
    if (tab !== 'video') return null;
    const bytes = selectedVideoFormat?.filesize_approx;
    if (!bytes || bytes <= 0) return null;
    return formatBytes(bytes);
  }, [tab, selectedVideoFormat]);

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
    <div className="surface-card space-y-4 p-4">
      <FormatTabs active={tab} onChange={setTab} />

      {tab === 'video' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-3">{t('picker.container')}</span>
            <div className="inline-flex rounded-control bg-surface-2 p-1">
              {(['mp4', 'webm'] as const).map((ext) => {
                const active = videoExt === ext;
                return (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => setVideoExt(ext)}
                    className={`relative min-h-[36px] rounded-chip px-3 text-xs font-semibold uppercase transition-colors duration-150 ${
                      active ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span>{ext}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 bottom-0 h-[2px] bg-accent"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-control border border-border">
            {activeFormats.map((fmt, index) => {
              const selected = fmt.format_id === selectedFormatId && fmt.height === selectedHeight;
              const isBest = index === 0;
              const isLowRes = fmt.height <= 240;

              return (
                <button
                  key={`${fmt.format_id}-${fmt.height}`}
                  type="button"
                  onClick={() => {
                    setSelectedHeight(fmt.height);
                    setSelectedFormatId(fmt.format_id);
                  }}
                  className={`flex min-h-[56px] w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors duration-150 first:rounded-t-[11px] last:rounded-b-[11px] ${
                    selected
                      ? 'bg-accent-tint ring-1 ring-inset ring-accent'
                      : 'hover:bg-surface-2'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      {selected && <Check className="h-4 w-4 text-accent" strokeWidth={2.5} />}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            isLowRes && !selected ? 'text-ink-2' : 'text-ink'
                          }`}
                        >
                          {fmt.label}
                        </span>
                        {isBest && (
                          <span className="text-[11px] font-semibold text-accent">Best</span>
                        )}
                      </div>
                      <p className="text-xs uppercase text-ink-3">
                        {videoExt}
                        {fmt.fps ? ` · ${Math.round(fmt.fps)}FPS` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-right text-xs font-medium text-ink-2 tabular-nums">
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
            <p className="mb-2 text-xs font-medium text-ink-3">{t('picker.container')}</p>
            <div className="grid grid-cols-3 gap-1 rounded-control bg-surface-2 p-1">
              {(['mp3', 'm4a', 'opus'] as const).map((fmt) => {
                const active = audioExt === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setAudioExt(fmt)}
                    className={`relative min-h-[44px] rounded-chip text-xs font-semibold uppercase transition-colors duration-150 ${
                      active ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    <span>{fmt}</span>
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
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-3">{t('picker.bitrate')}</p>
            <div className="divide-y divide-border overflow-hidden rounded-control border border-border">
              {([128, 192, 320] as const).map((kbps) => {
                const selected = audioBitrate === kbps;
                return (
                  <button
                    key={kbps}
                    type="button"
                    onClick={() => setAudioBitrate(kbps)}
                    className={`flex min-h-[48px] w-full items-center justify-between px-3.5 text-xs font-semibold tabular-nums transition-colors duration-150 first:rounded-t-[11px] last:rounded-b-[11px] ${
                      selected
                        ? 'bg-accent-tint text-ink ring-1 ring-inset ring-accent'
                        : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-4 w-4 items-center justify-center">
                        {selected && <Check className="h-4 w-4 text-accent" strokeWidth={2.5} />}
                      </span>
                      <span>{kbps} kbps</span>
                    </span>
                    {kbps === 320 && <span className="text-[11px] text-accent">Best</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'thumbnail' && (
        <p className="border-y border-border py-3 text-sm text-ink-2">{t('picker.thumbHint')}</p>
      )}

      {tab === 'gif' && (
        <p className="border-y border-border py-3 text-sm text-ink-2">{t('picker.gifHint')}</p>
      )}

      {(tab === 'video' || tab === 'audio' || tab === 'gif') && info.duration && info.duration > 2 && (
        <div className="border-t border-border pt-3">
          <div className="flex min-h-[44px] items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
              <Scissors className="h-4 w-4 text-ink-2" />
              {t('picker.trimTitle')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={trimEnabled}
              aria-label={t('picker.trimTitle')}
              onClick={() => setTrimEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                trimEnabled ? 'bg-accent' : 'bg-border-strong'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-surface transition-transform duration-150 ${
                  trimEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {trimEnabled && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 flex justify-between text-xs font-medium text-ink-3">
                    <span>{t('picker.startTime')}</span>
                    <span className="tabular-nums text-ink-2">{formatDuration(trimStart)}</span>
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
                    className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex justify-between text-xs font-medium text-ink-3">
                    <span>{t('picker.endTime')}</span>
                    <span className="tabular-nums text-ink-2">{formatDuration(trimEnd)}</span>
                  </label>
                  <input
                    type="number"
                    min={trimStart + 1}
                    max={maxDuration}
                    value={trimEnd}
                    onChange={(e) => {
                      const val = Math.min(
                        maxDuration,
                        Math.max(Number(e.target.value) || 1, trimStart + 1),
                      );
                      setTrimEnd(val);
                    }}
                    className="min-h-[44px] w-full rounded-control border border-border bg-surface-2 px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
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
                  className="w-full accent-[var(--accent)]"
                />
                <input
                  type="range"
                  aria-label="Trim end seconds"
                  min={trimStart + 1}
                  max={maxDuration}
                  value={trimEnd}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        disabled={!canDownload}
        onClick={handleStart}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-control bg-accent px-5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-3"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t('picker.downloadingBtn')}</span>
          </>
        ) : (
          <>
            <Download className="h-4 w-4" />
            <span className="tabular-nums">
              {selectedSizeText
                ? `${t('picker.downloadBtn')} · ${selectedSizeText}`
                : t('picker.downloadBtn')}
            </span>
          </>
        )}
      </motion.button>
    </div>
  );
}
