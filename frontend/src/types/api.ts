export type JobKind = 'video' | 'audio' | 'thumbnail' | 'gif' | 'zip';

export type JobStatus =
  | 'queued'
  | 'downloading'
  | 'merging'
  | 'converting'
  | 'done'
  | 'error'
  | 'cancelled';

export interface HealthResponse {
  status: string;
  app_name: string;
  ytdlp_version: string;
  ffmpeg_available: boolean;
  ffmpeg_version?: string | null;
}

export interface VideoFormatOption {
  format_id: string;
  height: number;
  width?: number | null;
  label: string;
  ext: string;
  fps?: number | null;
  filesize_approx?: number | null;
  has_audio: boolean;
  vcodec?: string | null;
}

export interface PlaylistEntry {
  id: string;
  index: number;
  title: string;
  url: string;
  duration?: number | null;
  thumbnail?: string | null;
  uploader?: string | null;
}

export interface InfoResponse {
  id: string;
  url: string;
  title: string;
  uploader?: string | null;
  duration?: number | null;
  view_count?: number | null;
  thumbnail?: string | null;
  extractor: string;
  webpage_url: string;
  is_playlist: boolean;
  playlist_count: number;
  playlist_entries: PlaylistEntry[];
  video_formats: VideoFormatOption[];
  webm_formats: VideoFormatOption[];
  audio_bitrates: number[];
}

export interface DownloadRequestPayload {
  url: string;
  kind: JobKind;
  format_id?: string;
  height?: number;
  ext?: 'mp4' | 'webm' | 'mp3' | 'm4a' | 'opus' | 'jpg' | 'gif';
  audio_bitrate?: 128 | 192 | 320;
  trim_start?: number;
  trim_end?: number;
  duration_hint?: number;
  title_hint?: string;
  thumbnail_hint?: string;
}

export interface BatchDownloadRequestPayload {
  items: { url: string; title?: string }[];
  kind: 'video' | 'audio';
  height?: number;
  ext?: 'mp4' | 'webm' | 'mp3' | 'm4a' | 'opus';
  audio_bitrate?: 128 | 192 | 320;
  as_zip: boolean;
  playlist_title?: string;
}

export interface JobPublic {
  job_id: string;
  url: string;
  kind: JobKind;
  status: JobStatus;
  progress: number;
  speed?: number | null;
  eta?: number | null;
  downloaded_bytes?: number | null;
  total_bytes?: number | null;
  title?: string | null;
  thumbnail?: string | null;
  filename?: string | null;
  file_size?: number | null;
  error_code?: string | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DMCAReportPayload {
  name: string;
  email: string;
  infringing_url: string;
  original_work_description: string;
  sworn_statement: boolean;
}

export interface DMCAReportResponse {
  report_id: string;
  status: string;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
}
