import { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Eye, Film, Globe, User } from 'lucide-react';
import { formatDuration, formatViewCount } from '../lib/utils';
import type { InfoResponse } from '../types/api';

export function PreviewCardSkeleton() {
  return (
    <div className="surface-card p-4" aria-busy="true">
      <div className="aspect-video w-full rounded-[12px] skeleton-shimmer" />
      <div className="mt-3.5 space-y-2.5">
        <div className="h-5 w-4/5 rounded-chip skeleton-shimmer" />
        <div className="h-4 w-1/2 rounded-chip skeleton-shimmer" />
      </div>
    </div>
  );
}

export function PreviewCard({ info }: { info: InfoResponse }) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const views = formatViewCount(info.view_count);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="surface-card p-4"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-surface-2">
        {info.thumbnail ? (
          <>
            {!imgLoaded && <div className="absolute inset-0 skeleton-shimmer" />}
            <img
              src={info.thumbnail}
              alt={info.title}
              loading="lazy"
              onLoad={() => setImgLoaded(true)}
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-3">
            <Film className="h-10 w-10" />
          </div>
        )}

        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-chip bg-[#0F0F11]/85 px-2 py-1 text-[11px] font-medium text-[#F4F4F5]">
          <Globe className="h-3 w-3" />
          {info.extractor}
        </span>

        {!info.is_playlist && info.duration !== null && info.duration !== undefined && (
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-chip bg-[#0F0F11]/85 px-2 py-1 text-xs font-medium text-[#F4F4F5] tabular-nums">
            <Clock className="h-3 w-3" />
            {formatDuration(info.duration)}
          </span>
        )}
      </div>

      <div className="mt-3.5">
        <h2 className="line-clamp-2 text-base font-semibold leading-snug text-ink">
          {info.title}
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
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
