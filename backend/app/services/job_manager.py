import asyncio
import logging
import shutil
import threading
import uuid
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Set

from app.core.config import Settings
from app.core.errors import AppError, ErrorCode, classify_ytdlp_error
from app.core.security import sanitize_filename, validate_url_with_redirects
from app.models.schemas import (
    BatchDownloadRequest,
    DownloadRequest,
    JobKind,
    JobPublic,
    JobRecord,
    JobStatus,
)
from app.services.job_store import JobStore
from app.services.ytdlp_service import DownloadCancelledError, execute_download_job

logger = logging.getLogger(__name__)

_SHORT_VIDEO_MAX_SECONDS = 900.0  # 15 minutes


class WeightedSlotPool:
    """Adaptive concurrency pool: light tasks use 1 slot, heavy tasks use all slots."""

    def __init__(self, capacity: int) -> None:
        self.capacity = max(1, capacity)
        self.used = 0
        self._cond = asyncio.Condition()

    async def acquire(self, weight: int, cancel_event: Optional[threading.Event] = None) -> int:
        w = min(max(1, weight), self.capacity)
        async with self._cond:
            while self.used + w > self.capacity:
                if cancel_event and cancel_event.is_set():
                    raise DownloadCancelledError("Cancelled while queued")
                await self._cond.wait()
            if cancel_event and cancel_event.is_set():
                raise DownloadCancelledError("Cancelled while queued")
            self.used += w
            return w

    async def release(self, weight: int) -> None:
        async with self._cond:
            self.used = max(0, self.used - weight)
            self._cond.notify_all()

    async def wake(self) -> None:
        async with self._cond:
            self._cond.notify_all()


def compute_job_weight(req: DownloadRequest, capacity: int) -> int:
    if capacity <= 1:
        return 1
    if req.kind in (JobKind.AUDIO, JobKind.THUMBNAIL, JobKind.GIF):
        return 1
    if req.kind == JobKind.ZIP:
        return capacity

    # VIDEO: light if trimmed <= 15m, or known <= 15m and <= 720p
    if req.trim_end is not None:
        trimmed_len = req.trim_end - (req.trim_start or 0.0)
        if trimmed_len <= _SHORT_VIDEO_MAX_SECONDS and (req.height is None or req.height <= 720):
            return 1
        return capacity

    if (
        req.duration_hint is not None
        and req.duration_hint <= _SHORT_VIDEO_MAX_SECONDS
        and (req.height is None or req.height <= 720)
    ):
        return 1

    return capacity


class JobManager:
    def __init__(
        self,
        store: JobStore,
        settings: Settings,
        cookie_path: Optional[Path] = None,
    ) -> None:
        self.store = store
        self.settings = settings
        self.cookie_path = cookie_path
        self.slot_pool = WeightedSlotPool(settings.MAX_CONCURRENT_JOBS)
        self.executor = ThreadPoolExecutor(max_workers=settings.MAX_CONCURRENT_JOBS + 2)
        self._cancel_events: Dict[str, threading.Event] = {}
        self._tasks: Dict[str, asyncio.Task] = {}
        self._subscribers: Dict[str, Set[asyncio.Queue]] = {}
        self._cleanup_task: Optional[asyncio.Task] = None

    async def startup(self) -> None:
        self.settings.download_path.mkdir(parents=True, exist_ok=True)
        await self.store.init()
        interrupted = await self.store.mark_interrupted_jobs()
        if interrupted:
            logger.info("Marked %d interrupted jobs from previous run as error.", interrupted)
        await self.cleanup_expired()
        self._cleanup_orphaned_dirs()
        self._cleanup_task = asyncio.create_task(self._cleanup_loop())

    async def shutdown(self) -> None:
        if self._cleanup_task:
            self._cleanup_task.cancel()
            try:
                await self._cleanup_task
            except asyncio.CancelledError:
                pass

        for ev in self._cancel_events.values():
            ev.set()

        for task in list(self._tasks.values()):
            task.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks.values(), return_exceptions=True)

        self.executor.shutdown(wait=False)

    def _cleanup_orphaned_dirs(self) -> None:
        base = self.settings.download_path
        if not base.exists():
            return
        cutoff_ts = (datetime.now(timezone.utc) - timedelta(minutes=self.settings.FILE_TTL_MINUTES)).timestamp()
        for child in base.iterdir():
            if child.name.startswith(".") or child == self.settings.db_file_path or child.name.startswith(self.settings.db_file_path.name):
                continue
            try:
                if child.is_dir() and child.stat().st_mtime < cutoff_ts:
                    shutil.rmtree(child, ignore_errors=True)
            except Exception:
                pass

    async def _cleanup_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(60)
                await self.cleanup_expired()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("Cleanup loop error: %s", exc)

    async def cleanup_expired(self) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=self.settings.FILE_TTL_MINUTES)
        expired = await self.store.list_expired_jobs(cutoff)
        removed = 0
        for job in expired:
            job_dir = self.settings.download_path / job.job_id
            if job_dir.exists():
                shutil.rmtree(job_dir, ignore_errors=True)
            if job.file_path:
                fp = Path(job.file_path)
                if fp.exists() and fp.is_file():
                    fp.unlink(missing_ok=True)
            await self.store.delete_job(job.job_id)
            self._cancel_events.pop(job.job_id, None)
            removed += 1
        if removed:
            logger.info("Cleaned up %d expired jobs.", removed)
        return removed

    def subscribe(self, job_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=100)
        self._subscribers.setdefault(job_id, set()).add(q)
        return q

    def unsubscribe(self, job_id: str, q: asyncio.Queue) -> None:
        subs = self._subscribers.get(job_id)
        if subs:
            subs.discard(q)
            if not subs:
                self._subscribers.pop(job_id, None)

    def _notify(self, job: JobRecord) -> None:
        subs = self._subscribers.get(job.job_id)
        if not subs:
            return
        payload = JobPublic.from_record(job).model_dump(mode="json")
        for q in list(subs):
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    async def submit_download(self, req: DownloadRequest) -> JobRecord:
        safe_url = await asyncio.get_running_loop().run_in_executor(
            self.executor,
            validate_url_with_redirects,
            req.url,
            self.settings.blocked_domains_list,
        )
        req = req.model_copy(update={"url": safe_url})

        now = datetime.now(timezone.utc)
        job_id = str(uuid.uuid4())
        job = JobRecord(
            job_id=job_id,
            url=req.url,
            kind=req.kind,
            status=JobStatus.QUEUED,
            progress=0.0,
            title=req.title_hint,
            thumbnail=req.thumbnail_hint,
            created_at=now,
            updated_at=now,
        )
        await self.store.create_job(job)

        cancel_event = threading.Event()
        self._cancel_events[job_id] = cancel_event

        task = asyncio.create_task(self._run_job(job, req, cancel_event))
        self._tasks[job_id] = task
        task.add_done_callback(lambda _: self._tasks.pop(job_id, None))
        return job

    async def submit_batch(self, req: BatchDownloadRequest) -> tuple[List[str], Optional[str]]:
        if len(req.items) > self.settings.MAX_PLAYLIST_ITEMS:
            raise AppError(
                ErrorCode.TOO_LARGE,
                f"Selection exceeds maximum of {self.settings.MAX_PLAYLIST_ITEMS} playlist items.",
                status_code=400,
            )

        job_ids: List[str] = []
        kind = JobKind.AUDIO if req.kind == "audio" else JobKind.VIDEO
        for item in req.items:
            dl_req = DownloadRequest(
                url=item.url,
                kind=kind,
                height=req.height if kind == JobKind.VIDEO else None,
                ext=req.ext,
                audio_bitrate=req.audio_bitrate if kind == JobKind.AUDIO else None,
                title_hint=item.title,
            )
            job = await self.submit_download(dl_req)
            job_ids.append(job.job_id)

        zip_job_id: Optional[str] = None
        if req.as_zip:
            now = datetime.now(timezone.utc)
            zip_job_id = str(uuid.uuid4())
            zip_job = JobRecord(
                job_id=zip_job_id,
                url=req.items[0].url,
                kind=JobKind.ZIP,
                status=JobStatus.QUEUED,
                progress=0.0,
                title=f"{req.playlist_title or 'playlist'} (ZIP)",
                created_at=now,
                updated_at=now,
            )
            await self.store.create_job(zip_job)
            cancel_event = threading.Event()
            self._cancel_events[zip_job_id] = cancel_event
            task = asyncio.create_task(self._run_zip_job(zip_job, job_ids, req.playlist_title or "playlist", cancel_event))
            self._tasks[zip_job_id] = task
            task.add_done_callback(lambda _: self._tasks.pop(zip_job_id, None))

        return job_ids, zip_job_id

    async def _run_job(self, job: JobRecord, req: DownloadRequest, cancel_event: threading.Event) -> None:
        loop = asyncio.get_running_loop()
        workdir = self.settings.download_path / job.job_id
        finished_flag = threading.Event()
        last_sent = {"status": None, "progress": -1.0}

        def on_progress(
            status: JobStatus,
            progress: float,
            speed: Optional[float],
            eta: Optional[int],
            downloaded: Optional[int],
            total: Optional[int],
            title: Optional[str],
            thumbnail: Optional[str],
        ) -> None:
            if finished_flag.is_set():
                return
            if status == last_sent["status"] and abs(progress - last_sent["progress"]) < 1.5:
                return
            last_sent["status"] = status
            last_sent["progress"] = progress

            job.status = status
            job.progress = progress
            job.speed = speed
            job.eta = eta
            job.downloaded_bytes = downloaded
            job.total_bytes = total
            if title:
                job.title = title
            if thumbnail:
                job.thumbnail = thumbnail
            job.updated_at = datetime.now(timezone.utc)
            snapshot = job.model_copy()
            asyncio.run_coroutine_threadsafe(self._persist_and_notify(snapshot), loop)

        acquired_weight = 0
        try:
            weight = compute_job_weight(req, self.slot_pool.capacity)
            acquired_weight = await self.slot_pool.acquire(weight, cancel_event)

            final_path, filename, mime = await loop.run_in_executor(
                self.executor,
                execute_download_job,
                req,
                workdir,
                self.settings,
                self.cookie_path,
                cancel_event,
                on_progress,
            )

            finished_flag.set()
            job.status = JobStatus.DONE
            job.progress = 100.0
            job.speed = None
            job.eta = 0
            job.filename = filename
            job.file_path = str(final_path)
            job.file_size = final_path.stat().st_size
            job.mime_type = mime
            job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(job.model_copy())

        except DownloadCancelledError:
            finished_flag.set()
            shutil.rmtree(workdir, ignore_errors=True)
            job.status = JobStatus.CANCELLED
            job.error_code = ErrorCode.JOB_CANCELLED.value
            job.error_message = "Download was cancelled."
            job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(job.model_copy())
        except Exception as exc:
            finished_flag.set()
            shutil.rmtree(workdir, ignore_errors=True)
            app_err = classify_ytdlp_error(exc)
            job.status = JobStatus.ERROR
            job.error_code = app_err.code.value
            job.error_message = app_err.message
            job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(job.model_copy())
        finally:
            if acquired_weight:
                await self.slot_pool.release(acquired_weight)
            finished_flag.set()
            self._cancel_events.pop(job.job_id, None)

    async def _run_zip_job(
        self,
        zip_job: JobRecord,
        child_job_ids: List[str],
        playlist_title: str,
        cancel_event: threading.Event,
    ) -> None:
        workdir = self.settings.download_path / zip_job.job_id
        workdir.mkdir(parents=True, exist_ok=True)
        try:
            total = len(child_job_ids)
            while True:
                if cancel_event.is_set():
                    raise DownloadCancelledError("ZIP job cancelled")

                children = [await self.store.get_job(cid) for cid in child_job_ids]
                finished = [
                    c for c in children
                    if c and c.status in (JobStatus.DONE, JobStatus.ERROR, JobStatus.CANCELLED)
                ]
                pct = sum((c.progress if c else 0.0) for c in children) / max(total, 1)
                zip_job.status = JobStatus.DOWNLOADING
                zip_job.progress = round(min(pct * 0.9, 90.0), 1)
                zip_job.updated_at = datetime.now(timezone.utc)
                await self._persist_and_notify(zip_job)

                if len(finished) == total:
                    break
                await asyncio.sleep(0.8)

            latest_children = [await self.store.get_job(cid) for cid in child_job_ids]
            done_children = [
                c for c in latest_children
                if c and c.status == JobStatus.DONE and c.file_path and Path(c.file_path).exists()
            ]
            if not done_children:
                raise AppError(ErrorCode.DOWNLOAD_FAILED, "None of the selected playlist items succeeded.", status_code=422)

            zip_job.status = JobStatus.MERGING
            zip_job.progress = 95.0
            zip_job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(zip_job)

            safe_name = f"{sanitize_filename(playlist_title)}.zip"
            zip_path = workdir / safe_name

            def build_zip() -> None:
                used_names: Set[str] = set()
                with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                    for idx, child in enumerate(done_children, start=1):
                        arcname = child.filename or f"item_{idx}"
                        if arcname in used_names:
                            stem = Path(arcname).stem
                            suffix = Path(arcname).suffix
                            arcname = f"{stem}_{idx}{suffix}"
                        used_names.add(arcname)
                        zf.write(child.file_path, arcname=arcname)

            await asyncio.get_running_loop().run_in_executor(self.executor, build_zip)

            zip_job.status = JobStatus.DONE
            zip_job.progress = 100.0
            zip_job.filename = safe_name
            zip_job.file_path = str(zip_path)
            zip_job.file_size = zip_path.stat().st_size
            zip_job.mime_type = "application/zip"
            zip_job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(zip_job)

        except DownloadCancelledError:
            shutil.rmtree(workdir, ignore_errors=True)
            zip_job.status = JobStatus.CANCELLED
            zip_job.error_code = ErrorCode.JOB_CANCELLED.value
            zip_job.error_message = "Batch download was cancelled."
            zip_job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(zip_job)
        except Exception as exc:
            shutil.rmtree(workdir, ignore_errors=True)
            app_err = classify_ytdlp_error(exc)
            zip_job.status = JobStatus.ERROR
            zip_job.error_code = app_err.code.value
            zip_job.error_message = app_err.message
            zip_job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(zip_job)
        finally:
            self._cancel_events.pop(zip_job.job_id, None)

    async def _persist_and_notify(self, job: JobRecord) -> None:
        await self.store.update_job(job)
        self._notify(job)

    async def get_job(self, job_id: str) -> Optional[JobRecord]:
        return await self.store.get_job(job_id)

    async def cancel_job(self, job_id: str) -> Optional[JobRecord]:
        job = await self.store.get_job(job_id)
        if not job:
            return None
        ev = self._cancel_events.get(job_id)
        if ev:
            ev.set()
            await self.slot_pool.wake()
        if job.status == JobStatus.QUEUED:
            job.status = JobStatus.CANCELLED
            job.error_code = ErrorCode.JOB_CANCELLED.value
            job.error_message = "Download was cancelled."
            job.updated_at = datetime.now(timezone.utc)
            await self._persist_and_notify(job)
        return job
