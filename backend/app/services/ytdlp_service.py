import base64
import logging
import mimetypes
import shutil
import subprocess
import threading
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx
import yt_dlp
from yt_dlp.utils import download_range_func

from app.core.config import Settings
from app.core.errors import AppError, ErrorCode, classify_ytdlp_error
from app.core.security import sanitize_filename, validate_url_syntax_and_ssrf
from app.models.schemas import (
    DownloadRequest,
    InfoResponse,
    JobKind,
    JobStatus,
    PlaylistEntry,
    VideoFormatOption,
)

logger = logging.getLogger(__name__)


class DownloadCancelledError(Exception):
    pass


def check_ffmpeg() -> Tuple[bool, Optional[str]]:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return False, None
    try:
        out = subprocess.check_output(
            [ffmpeg_bin, "-version"],
            stderr=subprocess.STDOUT,
            text=True,
            timeout=3,
        )
        first_line = out.splitlines()[0] if out else "ffmpeg available"
        return True, first_line
    except Exception:
        return True, "ffmpeg available"


def prepare_cookies_file(settings: Settings) -> Optional[Path]:
    if not settings.YTDLP_COOKIES_B64.strip():
        return None
    try:
        decoded = base64.b64decode(settings.YTDLP_COOKIES_B64.strip())
        cookie_path = settings.download_path / ".ytdlp_cookies.txt"
        cookie_path.parent.mkdir(parents=True, exist_ok=True)
        cookie_path.write_bytes(decoded)
        cookie_path.chmod(0o600)
        logger.info("Decoded YTDLP_COOKIES_B64 into temporary cookie file.")
        return cookie_path
    except Exception as exc:
        logger.warning("Failed to decode YTDLP_COOKIES_B64: %s", exc)
        return None


def _base_ydl_opts(settings: Settings, cookie_path: Optional[Path]) -> Dict[str, Any]:
    opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "no_color": True,
        "socket_timeout": settings.YTDLP_SOCKET_TIMEOUT,
        "retries": settings.YTDLP_RETRIES,
        "fragment_retries": settings.YTDLP_RETRIES,
        "noplaylist": True,
        "geo_bypass": True,
        "postprocessor_args": {"ffmpeg": ["-threads", "2"]},
    }
    if settings.YTDLP_PROXY.strip():
        opts["proxy"] = settings.YTDLP_PROXY.strip()
    if cookie_path and cookie_path.exists():
        opts["cookiefile"] = str(cookie_path)
    if shutil.which("deno"):
        opts["js_runtimes"] = {"deno": {}}
        opts["remote_components"] = ["ejs:github"]
    elif shutil.which("node"):
        opts["js_runtimes"] = {"node": {}}
        opts["remote_components"] = ["ejs:github"]
    return opts


def _estimate_filesize(fmt: Dict[str, Any], duration: Optional[float]) -> Optional[int]:
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if size and isinstance(size, (int, float)) and size > 0:
        return int(size)
    tbr = fmt.get("tbr") or fmt.get("vbr")
    if tbr and duration and duration > 0:
        # tbr is in kbps; add ~128 kbps if video-only
        effective_kbps = float(tbr) + (128.0 if fmt.get("acodec") in (None, "none") else 0.0)
        return int((effective_kbps * 1000 / 8) * duration)
    return None


def _score_format_for_ext(fmt: Dict[str, Any], target_ext: str) -> Tuple[int, int, float, int]:
    has_audio = 1 if fmt.get("acodec") not in (None, "none") else 0
    ext_match = 1 if (fmt.get("ext") or "").lower() == target_ext else 0
    fps = float(fmt.get("fps") or 0)
    tbr = float(fmt.get("tbr") or 0)
    return (ext_match, has_audio, fps, int(tbr))


def normalize_video_formats(
    raw_formats: List[Dict[str, Any]],
    duration: Optional[float],
    target_ext: str = "mp4",
) -> List[VideoFormatOption]:
    best_by_height: Dict[int, Dict[str, Any]] = {}

    for fmt in raw_formats or []:
        vcodec = fmt.get("vcodec")
        if vcodec in (None, "none"):
            continue
        height = fmt.get("height")
        if not height or not isinstance(height, int) or height < 144:
            continue

        fmt_ext = (fmt.get("ext") or "").lower()
        if target_ext == "webm" and fmt_ext != "webm" and "vp" not in str(vcodec).lower() and "av01" not in str(vcodec).lower():
            continue

        existing = best_by_height.get(height)
        if existing is None or _score_format_for_ext(fmt, target_ext) > _score_format_for_ext(existing, target_ext):
            best_by_height[height] = fmt

    options: List[VideoFormatOption] = []
    for height in sorted(best_by_height.keys(), reverse=True):
        fmt = best_by_height[height]
        label = f"{height}p"
        if height >= 2160:
            label = "4K (2160p)"
        elif height >= 1440:
            label = "2K (1440p)"
        elif height >= 1080:
            label = "1080p HD"
        elif height >= 720:
            label = "720p HD"

        options.append(
            VideoFormatOption(
                format_id=str(fmt.get("format_id") or f"best_{height}"),
                height=height,
                width=fmt.get("width"),
                label=label,
                ext=target_ext,
                fps=fmt.get("fps"),
                filesize_approx=_estimate_filesize(fmt, duration),
                has_audio=fmt.get("acodec") not in (None, "none"),
                vcodec=fmt.get("vcodec"),
            )
        )

    # Fallback if extractor didn't populate height metadata (e.g. direct video file)
    if not options and target_ext == "mp4":
        for fmt in raw_formats or []:
            if fmt.get("vcodec") not in (None, "none") or (fmt.get("ext") in ("mp4", "mov", "mkv", "webm")):
                options.append(
                    VideoFormatOption(
                        format_id=str(fmt.get("format_id") or "best"),
                        height=int(fmt.get("height") or 720),
                        width=fmt.get("width"),
                        label="Best available",
                        ext="mp4",
                        fps=fmt.get("fps"),
                        filesize_approx=_estimate_filesize(fmt, duration),
                        has_audio=True,
                        vcodec=fmt.get("vcodec"),
                    )
                )
                break

    return options


def normalize_info(info: Dict[str, Any], original_url: str, max_playlist_items: int) -> InfoResponse:
    is_playlist = info.get("_type") in ("playlist", "multi_video") or bool(info.get("entries"))

    if is_playlist:
        raw_entries = [e for e in (info.get("entries") or []) if e]
        entries: List[PlaylistEntry] = []
        for idx, entry in enumerate(raw_entries[:max_playlist_items], start=1):
            entry_url = entry.get("webpage_url") or entry.get("url") or ""
            if entry_url and not entry_url.startswith(("http://", "https://")):
                # yt-dlp flat playlist on YouTube uses bare video ID
                if "youtube" in (info.get("extractor") or "").lower():
                    entry_url = f"https://www.youtube.com/watch?v={entry_url}"
            thumb = entry.get("thumbnail")
            if not thumb and isinstance(entry.get("thumbnails"), list) and entry["thumbnails"]:
                thumb = entry["thumbnails"][-1].get("url")
            entries.append(
                PlaylistEntry(
                    id=str(entry.get("id") or idx),
                    index=idx,
                    title=entry.get("title") or f"Item {idx}",
                    url=entry_url or original_url,
                    duration=entry.get("duration"),
                    thumbnail=thumb,
                    uploader=entry.get("uploader") or entry.get("channel") or info.get("uploader"),
                )
            )

        thumb = info.get("thumbnail")
        if not thumb and entries:
            thumb = entries[0].thumbnail

        return InfoResponse(
            id=str(info.get("id") or "playlist"),
            url=original_url,
            title=info.get("title") or "Playlist",
            uploader=info.get("uploader") or info.get("channel"),
            duration=None,
            view_count=info.get("view_count"),
            thumbnail=thumb,
            extractor=str(info.get("extractor_key") or info.get("extractor") or "Playlist"),
            webpage_url=info.get("webpage_url") or original_url,
            is_playlist=True,
            playlist_count=len(raw_entries),
            playlist_entries=entries,
        )

    if info.get("is_live"):
        raise AppError(
            ErrorCode.LIVE_STREAM_UNSUPPORTED,
            "Live streams cannot be downloaded while broadcasting.",
            status_code=422,
        )

    duration = info.get("duration")
    raw_formats = info.get("formats") or []
    mp4_formats = normalize_video_formats(raw_formats, duration, target_ext="mp4")
    webm_formats = normalize_video_formats(raw_formats, duration, target_ext="webm")

    thumbnail = info.get("thumbnail")
    if not thumbnail and isinstance(info.get("thumbnails"), list) and info["thumbnails"]:
        thumbnail = info["thumbnails"][-1].get("url")

    return InfoResponse(
        id=str(info.get("id") or "video"),
        url=original_url,
        title=info.get("title") or "Untitled Video",
        uploader=info.get("uploader") or info.get("channel") or info.get("creator"),
        duration=duration,
        view_count=info.get("view_count"),
        thumbnail=thumbnail,
        extractor=str(info.get("extractor_key") or info.get("extractor") or "Web"),
        webpage_url=info.get("webpage_url") or original_url,
        is_playlist=False,
        playlist_count=0,
        playlist_entries=[],
        video_formats=mp4_formats,
        webm_formats=webm_formats,
    )


def _is_youtube_client_retryable(exc: Exception) -> bool:
    if isinstance(exc, (DownloadCancelledError, AppError)):
        return False
    msg = str(exc).lower()
    return any(
        needle in msg
        for needle in (
            "page needs to be reloaded",
            "requested format is not available",
            "po token",
            "cookies",
            "sign in",
            "confirm you're not a bot",
            "confirm you’re not a bot",
        )
    )


def _run_ydl_with_fallbacks(
    base_opts: Dict[str, Any],
    runner: Callable[[yt_dlp.YoutubeDL], Any],
    url: str,
    cookie_path: Optional[Path],
) -> Any:
    attempts: List[Dict[str, Any]] = [dict(base_opts)]

    alt_clients = {"youtube": {"player_client": ["mweb", "android", "android_vr"]}}
    opts_alt = dict(base_opts)
    opts_alt["extractor_args"] = {**(base_opts.get("extractor_args") or {}), **alt_clients}
    attempts.append(opts_alt)

    if cookie_path and cookie_path.exists():
        opts_no_cookie = dict(opts_alt)
        opts_no_cookie.pop("cookiefile", None)
        attempts.append(opts_no_cookie)

    last_exc: Optional[Exception] = None
    for idx, opts in enumerate(attempts):
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                return runner(ydl)
        except DownloadCancelledError:
            raise
        except AppError:
            raise
        except Exception as exc:
            last_exc = exc
            if idx == 0 and not _is_youtube_client_retryable(exc):
                break
            logger.warning("yt-dlp attempt %d failed for %s: %s", idx + 1, url, exc)

    assert last_exc is not None
    raise classify_ytdlp_error(last_exc) from last_exc


def fetch_media_info(url: str, settings: Settings, cookie_path: Optional[Path]) -> InfoResponse:
    opts = _base_ydl_opts(settings, cookie_path)
    opts["noplaylist"] = False
    opts["extract_flat"] = "in_playlist"
    opts["playlistend"] = settings.MAX_PLAYLIST_ITEMS + 5

    info = _run_ydl_with_fallbacks(
        opts,
        lambda ydl: ydl.extract_info(url, download=False),
        url,
        cookie_path,
    )

    if not info:
        raise AppError(ErrorCode.NOT_FOUND, "Could not retrieve metadata for this URL.", status_code=404)

    normalized = normalize_info(info, url, settings.MAX_PLAYLIST_ITEMS)

    if not normalized.is_playlist and normalized.duration and normalized.duration > settings.MAX_DURATION_SECONDS:
        max_mins = settings.MAX_DURATION_SECONDS // 60
        raise AppError(
            ErrorCode.TOO_LONG,
            f"Video exceeds the maximum duration limit of {max_mins} minutes.",
            status_code=422,
        )

    return normalized


def _find_downloaded_file(workdir: Path, exclude_names: Optional[set] = None) -> Optional[Path]:
    exclude = exclude_names or set()
    candidates = [
        p for p in workdir.iterdir()
        if p.is_file() and p.name not in exclude and not p.name.endswith((".part", ".ytdl"))
    ]
    if not candidates:
        return None
    candidates.sort(key=lambda p: p.stat().st_size, reverse=True)
    return candidates[0]


def _run_ffmpeg_cmd(cmd: List[str], cancel_event: threading.Event) -> None:
    if cmd and cmd[0] == "ffmpeg" and "-threads" not in cmd:
        cmd = [cmd[0], "-threads", "2", *cmd[1:]]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    while proc.poll() is None:
        if cancel_event.is_set():
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
            raise DownloadCancelledError("Download cancelled by user")
        threading.Event().wait(0.2)

    if proc.returncode != 0:
        _, stderr = proc.communicate()
        raise RuntimeError(f"FFmpeg failed: {(stderr or '')[-400:]}")


def execute_download_job(
    req: DownloadRequest,
    workdir: Path,
    settings: Settings,
    cookie_path: Optional[Path],
    cancel_event: threading.Event,
    on_progress: Callable[[JobStatus, float, Optional[float], Optional[int], Optional[int], Optional[int], Optional[str], Optional[str]], None],
) -> Tuple[Path, str, str]:
    """
    Runs synchronously inside thread executor.
    Returns (final_file_path, sanitized_download_filename, mime_type).
    """
    workdir.mkdir(parents=True, exist_ok=True)

    # First extract metadata cleanly so we enforce duration/live/DRM limits and get title
    opts_info = _base_ydl_opts(settings, cookie_path)
    info = _run_ydl_with_fallbacks(
        opts_info,
        lambda ydl: ydl.extract_info(req.url, download=False),
        req.url,
        cookie_path,
    )

    if not info:
        raise AppError(ErrorCode.NOT_FOUND, "Video metadata could not be loaded.", status_code=404)

    if info.get("is_live"):
        raise AppError(ErrorCode.LIVE_STREAM_UNSUPPORTED, "Live streams are not supported.", status_code=422)

    duration = info.get("duration")
    if duration and duration > settings.MAX_DURATION_SECONDS and req.trim_end is None:
        raise AppError(
            ErrorCode.TOO_LONG,
            f"Video exceeds maximum allowed duration ({settings.MAX_DURATION_SECONDS // 60} min).",
            status_code=422,
        )

    title = info.get("title") or req.title_hint or "grabit_media"
    thumbnail = info.get("thumbnail") or req.thumbnail_hint
    safe_base = sanitize_filename(title)

    on_progress(JobStatus.DOWNLOADING, 1.0, None, None, None, None, title, thumbnail)

    if cancel_event.is_set():
        raise DownloadCancelledError("Cancelled")

    # 1. THUMBNAIL MODE
    if req.kind == JobKind.THUMBNAIL:
        thumb_url = info.get("thumbnail")
        if not thumb_url and isinstance(info.get("thumbnails"), list) and info["thumbnails"]:
            thumb_url = info["thumbnails"][-1].get("url")
        if not thumb_url:
            raise AppError(ErrorCode.NOT_FOUND, "No thumbnail available for this media.", status_code=404)

        validate_url_syntax_and_ssrf(thumb_url, blocked_domains=settings.blocked_domains_list)
        raw_thumb = workdir / "raw_thumb"
        out_jpg = workdir / f"{safe_base}.jpg"

        with httpx.Client(follow_redirects=True, timeout=20.0) as client:
            resp = client.get(thumb_url)
            resp.raise_for_status()
            if len(resp.content) > settings.max_filesize_bytes:
                raise AppError(ErrorCode.TOO_LARGE, "Thumbnail exceeds maximum filesize.", status_code=422)
            raw_thumb.write_bytes(resp.content)

        on_progress(JobStatus.CONVERTING, 75.0, None, None, len(resp.content), len(resp.content), title, thumbnail)
        _run_ffmpeg_cmd(["ffmpeg", "-y", "-i", str(raw_thumb), "-q:v", "2", str(out_jpg)], cancel_event)
        raw_thumb.unlink(missing_ok=True)
        return out_jpg, f"{safe_base}.jpg", "image/jpeg"

    # Optional trim ranges
    trim_start = req.trim_start
    trim_end = req.trim_end
    if req.kind == JobKind.GIF:
        start = trim_start or 0.0
        max_gif_end = start + float(settings.GIF_MAX_DURATION_SECONDS)
        end = min(trim_end, max_gif_end) if trim_end is not None else max_gif_end
        if duration and end > duration:
            end = float(duration)
        if end <= start:
            end = start + min(5.0, float(settings.GIF_MAX_DURATION_SECONDS))
        trim_start, trim_end = start, end

    has_trim = trim_start is not None or trim_end is not None

    # Progress hook shared for yt-dlp downloads
    def progress_hook(d: Dict[str, Any]) -> None:
        if cancel_event.is_set():
            raise DownloadCancelledError("Cancelled by user")
        status_str = d.get("status")
        if status_str == "downloading":
            downloaded = d.get("downloaded_bytes") or 0
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            pct = (downloaded / total * 100.0) if total > 0 else 0.0
            pct = min(max(pct, 0.0), 95.0)
            speed = d.get("speed")
            eta = d.get("eta")
            if has_trim:
                if downloaded > settings.max_filesize_bytes:
                    raise AppError(
                        ErrorCode.TOO_LARGE,
                        f"Trimmed download exceeds the {settings.MAX_FILESIZE_MB} MB size limit.",
                        status_code=422,
                    )
            elif total and total > settings.max_filesize_bytes:
                raise AppError(
                    ErrorCode.TOO_LARGE,
                    f"File exceeds the {settings.MAX_FILESIZE_MB} MB size limit.",
                    status_code=422,
                )
            on_progress(
                JobStatus.DOWNLOADING,
                round(pct, 1),
                float(speed) if speed else None,
                int(eta) if eta is not None else None,
                int(downloaded),
                int(total) if total else None,
                title,
                thumbnail,
            )
        elif status_str == "finished":
            on_progress(JobStatus.MERGING, 96.0, None, 0, d.get("downloaded_bytes"), d.get("total_bytes"), title, thumbnail)

    def postprocessor_hook(d: Dict[str, Any]) -> None:
        if cancel_event.is_set():
            raise DownloadCancelledError("Cancelled by user")
        if d.get("status") == "started":
            on_progress(JobStatus.CONVERTING, 97.0, None, 0, None, None, title, thumbnail)

    ydl_opts = _base_ydl_opts(settings, cookie_path)
    ydl_opts.update(
        {
            "outtmpl": str(workdir / "media.%(ext)s"),
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
        }
    )
    if not has_trim:
        ydl_opts["max_filesize"] = settings.max_filesize_bytes

    if has_trim:
        s_val = float(trim_start or 0.0)
        e_val = float(trim_end if trim_end is not None else (duration or s_val + 3600.0))
        ydl_opts["download_ranges"] = download_range_func(None, [(s_val, e_val)])
        ydl_opts["force_keyframes_at_cuts"] = True

    # 3. AUDIO MODE
    if req.kind == JobKind.AUDIO:
        audio_ext = req.ext if req.ext in ("mp3", "m4a", "opus") else "mp3"
        bitrate = str(req.audio_bitrate or 192)
        ydl_opts.update(
            {
                "format": "bestaudio/best",
                "postprocessors": [
                    {
                        "key": "FFmpegExtractAudio",
                        "preferredcodec": audio_ext,
                        "preferredquality": bitrate,
                    }
                ],
            }
        )
        _run_ydl_with_fallbacks(
            ydl_opts,
            lambda ydl: ydl.download([req.url]),
            req.url,
            cookie_path,
        )

        out_file = _find_downloaded_file(workdir)
        if not out_file:
            raise AppError(ErrorCode.DOWNLOAD_FAILED, "Audio output file was not created.", status_code=500)

        final_name = f"{safe_base}.{out_file.suffix.lstrip('.') or audio_ext}"
        final_path = workdir / final_name
        if out_file != final_path:
            out_file.rename(final_path)

        if final_path.stat().st_size > settings.max_filesize_bytes:
            raise AppError(ErrorCode.TOO_LARGE, f"Output exceeds {settings.MAX_FILESIZE_MB} MB.", status_code=422)

        mime = mimetypes.guess_type(final_name)[0] or "audio/mpeg"
        return final_path, final_name, mime

    # 4. VIDEO / GIF MODE
    target_ext = req.ext if req.ext in ("mp4", "webm") else "mp4"
    if req.kind == JobKind.GIF:
        target_ext = "mp4"

    if req.format_id and req.format_id != "best":
        if target_ext == "webm":
            fmt_selector = f"{req.format_id}+bestaudio[ext=webm]/bestvideo[height<={req.height or 2160}][ext=webm]+bestaudio[ext=webm]/best[ext=webm]/best"
        else:
            fmt_selector = f"{req.format_id}+bestaudio[ext=m4a]/bestvideo[height<={req.height or 2160}][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"
    elif req.height:
        if target_ext == "webm":
            fmt_selector = f"bestvideo[height<={req.height}][ext=webm]+bestaudio[ext=webm]/bestvideo[height<={req.height}]+bestaudio/best[height<={req.height}]/best"
        else:
            fmt_selector = f"bestvideo[height<={req.height}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={req.height}]+bestaudio/best[height<={req.height}]/best"
    else:
        fmt_selector = "bestvideo+bestaudio/best" if target_ext == "webm" else "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"

    ydl_opts.update(
        {
            "format": fmt_selector,
            "merge_output_format": target_ext,
        }
    )

    _run_ydl_with_fallbacks(
        ydl_opts,
        lambda ydl: ydl.download([req.url]),
        req.url,
        cookie_path,
    )

    downloaded_file = _find_downloaded_file(workdir)
    if not downloaded_file:
        raise AppError(ErrorCode.DOWNLOAD_FAILED, "Downloaded media file not found.", status_code=500)

    # For GIF: convert to optimized 480px GIF capped at GIF_MAX_DURATION_SECONDS
    if req.kind == JobKind.GIF:
        on_progress(JobStatus.CONVERTING, 97.0, None, 0, None, None, title, thumbnail)
        gif_path = workdir / f"{safe_base}.gif"
        clip_dur = min(float((trim_end or 15.0) - (trim_start or 0.0)), float(settings.GIF_MAX_DURATION_SECONDS))
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(downloaded_file),
            "-t",
            f"{clip_dur:.2f}",
            "-vf",
            "fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
            str(gif_path),
        ]
        _run_ffmpeg_cmd(cmd, cancel_event)
        downloaded_file.unlink(missing_ok=True)
        return gif_path, f"{safe_base}.gif", "image/gif"

    # Guarantee exact trim via FFmpeg if video duration still exceeds requested trim window
    if has_trim and trim_end is not None:
        # Check if downloaded file is longer than requested window + 2s tolerance
        try:
            probe = subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=noprint_wrappers=1:nokey=1",
                    str(downloaded_file),
                ],
                text=True,
                timeout=5,
            ).strip()
            actual_dur = float(probe) if probe else 0.0
            requested_dur = float(trim_end) - float(trim_start or 0.0)
            if actual_dur > requested_dur + 2.5:
                on_progress(JobStatus.CONVERTING, 98.0, None, 0, None, None, title, thumbnail)
                trimmed_path = workdir / f"trimmed_{safe_base}.{target_ext}"
                _run_ffmpeg_cmd(
                    [
                        "ffmpeg",
                        "-y",
                        "-ss",
                        f"{float(trim_start or 0.0):.2f}",
                        "-t",
                        f"{requested_dur:.2f}",
                        "-i",
                        str(downloaded_file),
                        "-c",
                        "copy",
                        str(trimmed_path),
                    ],
                    cancel_event,
                )
                downloaded_file.unlink(missing_ok=True)
                downloaded_file = trimmed_path
        except DownloadCancelledError:
            raise
        except Exception:
            pass

    final_ext = downloaded_file.suffix.lstrip(".") or target_ext
    final_name = f"{safe_base}.{final_ext}"
    final_path = workdir / final_name
    if downloaded_file != final_path:
        downloaded_file.rename(final_path)

    if final_path.stat().st_size > settings.max_filesize_bytes:
        raise AppError(ErrorCode.TOO_LARGE, f"Output exceeds {settings.MAX_FILESIZE_MB} MB.", status_code=422)

    mime = mimetypes.guess_type(final_name)[0] or f"video/{final_ext}"
    return final_path, final_name, mime
