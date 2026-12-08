import { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Eye, Film, User } from 'lucide-react';
import { formatDuration, formatViewCount } from '../lib/utils';
import type { InfoResponse } from '../types/api';

export function PreviewCardSkeleton() {
  return (
    <div className="glass-card overflow-hidden rounded-3xl p-4 shadow-soft" aria-busy="true">
      <div className="aspect-video w-full rounded-2xl skeleton-shimmer" />
      <div className="mt-4 space-y-2.5">
        <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
        <div className="h-4 w-1/2 rounded-lg skeleton-shimmer" />
      </div>
    </div>
  );
}

export function PreviewCard({ info }: { info: InfoResponse }) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const views = formatViewCount(info.view_count);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card overflow-hidden rounded-3xl p-4 shadow-soft"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-surface-muted">
        {info.thumbnail ? (
          <>
            {!imgLoaded && <div className="absolute inset-0 skeleton-shimmer" />}
            <img
              src={info.thumbnail}
              alt={info.title}
              loading="lazy"
              onLoad={() => setImgLoaded(true)}
              className={`h-full w-full object-cover transition duration-500 ${
                imgLoaded ? 'blur-0 opacity-100' : 'scale-105 opacity-0 blur-md'
              }`}
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-muted">
            <Film className="h-10 w-10" />
          </div>
        )}

        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
          {info.extractor}
        </span>

        {!info.is_playlist && info.duration !== null && info.duration !== undefined && (
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md tabular-nums">
            <Clock className="h-3 w-3" />
            {formatDuration(info.duration)}
          </span>
        )}
      </div>

      <div className="mt-3.5">
        <h2 className="line-clamp-2 text-base font-bold leading-snug text-ink">{info.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          {info.uploader && (
            <span className="inline-flex items-center gap-1.5 truncate">
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{info.uploader}</span>
            </span>
          )}
          {views && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              {views} views
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
