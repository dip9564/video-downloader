import asyncio
import json
import re
from pathlib import Path
from typing import AsyncGenerator, Optional

import yt_dlp
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from slowapi import Limiter
from slowapi.util import get_remote_address
from sse_starlette.sse import EventSourceResponse

from app.core.config import Settings, get_settings
from app.core.errors import AppError, ErrorCode
from app.core.security import build_content_disposition, safe_join, validate_url_with_redirects
from app.models.schemas import (
    BatchDownloadRequest,
    BatchDownloadResponse,
    DMCAReportRequest,
    DMCAReportResponse,
    DownloadRequest,
    DownloadResponse,
    HealthResponse,
    InfoRequest,
    InfoResponse,
    JobPublic,
    JobStatus,
)
from app.services.job_manager import JobManager
from app.services.ytdlp_service import check_ffmpeg, fetch_media_info

limiter = Limiter(key_func=get_remote_address)
router = APIRouter(prefix="/api")

_RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")


def get_job_manager(request: Request) -> JobManager:
    return request.app.state.job_manager


def get_cookie_path(request: Request) -> Optional[Path]:
    return getattr(request.app.state, "cookie_path", None)


@router.get("/health", response_model=HealthResponse)
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    ffmpeg_ok, ffmpeg_ver = check_ffmpeg()
    return HealthResponse(
        status="ok",
        app_name=settings.APP_NAME,
        ytdlp_version=getattr(yt_dlp.version, "__version__", "unknown"),
        ffmpeg_available=ffmpeg_ok,
        ffmpeg_version=ffmpeg_ver,
    )
@router.head("/health", status_code=200)
async def health_check_head():
    return Response(status_code=200)

@router.post("/info", response_model=InfoResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_INFO)
async def get_media_info(
    request: Request,
    body: InfoRequest,
    settings: Settings = Depends(get_settings),
    job_manager: JobManager = Depends(get_job_manager),
    cookie_path: Optional[Path] = Depends(get_cookie_path),
) -> InfoResponse:
    loop = asyncio.get_running_loop()
    safe_url = await loop.run_in_executor(
        job_manager.executor,
        validate_url_with_redirects,
        body.url,
        settings.blocked_domains_list,
    )
    return await loop.run_in_executor(
        job_manager.executor,
        fetch_media_info,
        safe_url,
        settings,
        cookie_path,
    )


@router.post("/download", response_model=DownloadResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_DOWNLOAD)
async def start_download(
    request: Request,
    body: DownloadRequest,
    job_manager: JobManager = Depends(get_job_manager),
) -> DownloadResponse:
    job = await job_manager.submit_download(body)
    return DownloadResponse(job_id=job.job_id)


@router.post("/download/batch", response_model=BatchDownloadResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_DOWNLOAD)
async def start_batch_download(
    request: Request,
    body: BatchDownloadRequest,
    job_manager: JobManager = Depends(get_job_manager),
) -> BatchDownloadResponse:
    job_ids, zip_job_id = await job_manager.submit_batch(body)
    return BatchDownloadResponse(job_ids=job_ids, zip_job_id=zip_job_id)


@router.get("/jobs/{job_id}", response_model=JobPublic)
async def get_job_status(
    job_id: str,
    job_manager: JobManager = Depends(get_job_manager),
) -> JobPublic:
    job = await job_manager.get_job(job_id)
    if not job:
        raise AppError(ErrorCode.NOT_FOUND, "Download job not found or expired.", status_code=404)
    return JobPublic.from_record(job)


@router.post("/jobs/{job_id}/cancel", response_model=JobPublic)
async def cancel_job(
    job_id: str,
    job_manager: JobManager = Depends(get_job_manager),
) -> JobPublic:
    job = await job_manager.cancel_job(job_id)
    if not job:
        raise AppError(ErrorCode.NOT_FOUND, "Download job not found or expired.", status_code=404)
    return JobPublic.from_record(job)


@router.get("/progress/{job_id}")
async def stream_progress(
    request: Request,
    job_id: str,
    job_manager: JobManager = Depends(get_job_manager),
) -> EventSourceResponse:
    initial_job = await job_manager.get_job(job_id)
    if not initial_job:
        raise AppError(ErrorCode.NOT_FOUND, "Download job not found or expired.", status_code=404)

    queue = job_manager.subscribe(job_id)

    async def event_generator() -> AsyncGenerator[dict, None]:
        try:
            # Emit initial snapshot immediately
            yield {
                "event": "progress",
                "data": json.dumps(JobPublic.from_record(initial_job).model_dump(mode="json")),
            }
            if initial_job.status in (JobStatus.DONE, JobStatus.ERROR, JobStatus.CANCELLED):
                return

            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield {
                        "event": "progress",
                        "data": json.dumps(payload),
                    }
                    if payload.get("status") in (
                        JobStatus.DONE.value,
                        JobStatus.ERROR.value,
                        JobStatus.CANCELLED.value,
                    ):
                        break
                except asyncio.TimeoutError:
                    # Heartbeat comment keeps Render proxy connection alive
                    yield {"comment": "heartbeat"}
        finally:
            job_manager.unsubscribe(job_id, queue)

    return EventSourceResponse(
        event_generator(),
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.api_route("/file/{job_id}", methods=["GET", "HEAD"])
async def download_file(
    request: Request,
    job_id: str,
    job_manager: JobManager = Depends(get_job_manager),
    settings: Settings = Depends(get_settings),
) -> Response:
    job = await job_manager.get_job(job_id)
    if not job:
        raise AppError(ErrorCode.NOT_FOUND, "Download job not found or expired.", status_code=404)
    if job.status != JobStatus.DONE or not job.file_path or not job.filename:
        raise AppError(ErrorCode.NOT_FOUND, "File is not ready for download yet.", status_code=404)

    job_dir = settings.download_path / job.job_id
    file_path = safe_join(job_dir, Path(job.file_path).name)
    if not file_path.exists() or not file_path.is_file():
        raise AppError(ErrorCode.NOT_FOUND, "File has expired and been removed.", status_code=404)

    disposition = build_content_disposition(job.filename)
    media_type = job.mime_type or "application/octet-stream"
    file_size = file_path.stat().st_size

    if request.method == "HEAD":
        return Response(
            status_code=200,
            media_type=media_type,
            headers={
                "Content-Length": str(file_size),
                "Accept-Ranges": "bytes",
                "Content-Disposition": disposition,
            },
        )

    range_header = request.headers.get("range")
    if range_header:
        match = _RANGE_RE.match(range_header.strip())
        if match:
            start_str, end_str = match.groups()
            start = int(start_str) if start_str else 0
            end = int(end_str) if end_str else file_size - 1
            if start >= file_size or end >= file_size or start > end:
                return Response(
                    status_code=416,
                    headers={"Content-Range": f"bytes */{file_size}"},
                )
            chunk_size = end - start + 1

            async def range_stream():
                with open(file_path, "rb") as f:
                    f.seek(start)
                    remaining = chunk_size
                    while remaining > 0:
                        data = f.read(min(65536, remaining))
                        if not data:
                            break
                        remaining -= len(data)
                        yield data

            return StreamingResponse(
                range_stream(),
                status_code=206,
                media_type=media_type,
                headers={
                    "Content-Range": f"bytes {start}-{end}/{file_size}",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str(chunk_size),
                    "Content-Disposition": disposition,
                },
            )

    return FileResponse(
        path=file_path,
        media_type=media_type,
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
            "Content-Disposition": disposition,
        },
    )


@router.post("/report", response_model=DMCAReportResponse)
async def submit_dmca_report(
    body: DMCAReportRequest,
    job_manager: JobManager = Depends(get_job_manager),
) -> DMCAReportResponse:
    report_id = await job_manager.store.save_dmca_report(
        name=body.name.strip(),
        email=body.email.strip(),
        infringing_url=body.infringing_url.strip(),
        original_work_description=body.original_work_description.strip(),
        sworn_statement=body.sworn_statement,
    )
    return DMCAReportResponse(
        report_id=report_id,
        status="received",
        message="Your copyright/DMCA report has been recorded and will be reviewed promptly.",
    )
