from datetime import datetime, timedelta, timezone
from pathlib import Path
import time
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.schemas import BatchDownloadRequest, BatchItem, DownloadRequest, JobKind, JobRecord, JobStatus
from app.services.job_manager import JobManager
from app.services.job_store import SQLiteJobStore


@pytest.mark.asyncio
async def test_sqlite_job_store_and_cleanup(tmp_path: Path):
    dl_dir = tmp_path / "downloads"
    db_path = tmp_path / "test.db"
    settings = Settings(DOWNLOAD_DIR=str(dl_dir), DB_PATH=str(db_path), FILE_TTL_MINUTES=5)
    store = SQLiteJobStore(db_path)
    manager = JobManager(store=store, settings=settings)
    await manager.startup()

    try:
        old_time = datetime.now(timezone.utc) - timedelta(minutes=10)
        job_dir = dl_dir / "old-job-1"
        job_dir.mkdir(parents=True, exist_ok=True)
        dummy_file = job_dir / "video.mp4"
        dummy_file.write_bytes(b"12345")

        old_job = JobRecord(
            job_id="old-job-1",
            url="https://example.com/v.mp4",
            kind=JobKind.VIDEO,
            status=JobStatus.DONE,
            progress=100.0,
            filename="video.mp4",
            file_path=str(dummy_file),
            file_size=5,
            created_at=old_time,
            updated_at=old_time,
        )
        await store.create_job(old_job)
        assert await store.get_job("old-job-1") is not None

        removed = await manager.cleanup_expired()
        assert removed == 1
        assert await store.get_job("old-job-1") is None
        assert not dummy_file.exists()
    finally:
        await manager.shutdown()


@pytest.mark.asyncio
async def test_job_lifecycle_success_and_cancel(tmp_path: Path, monkeypatch):
    dl_dir = tmp_path / "downloads"
    db_path = tmp_path / "test.db"
    settings = Settings(DOWNLOAD_DIR=str(dl_dir), DB_PATH=str(db_path))
    store = SQLiteJobStore(db_path)
    manager = JobManager(store=store, settings=settings)
    await manager.startup()

    monkeypatch.setattr("app.services.job_manager.validate_url_with_redirects", lambda u, blocked_domains=None: u)

    def fake_exec(req, workdir, settings, cookie_path, cancel_event, on_progress):
        workdir.mkdir(parents=True, exist_ok=True)
        if "slow" in req.url:
            for i in range(20):
                if cancel_event.is_set():
                    from app.services.ytdlp_service import DownloadCancelledError
                    raise DownloadCancelledError("cancelled")
                on_progress(JobStatus.DOWNLOADING, i * 5.0, 1000.0, 5, i * 100, 2000, "Slow Video", None)
                time.sleep(0.05)
        out = workdir / "sample.mp4"
        out.write_bytes(b"mp4data")
        return out, "sample.mp4", "video/mp4"

    monkeypatch.setattr("app.services.job_manager.execute_download_job", fake_exec)

    try:
        # 1. Normal completion
        job = await manager.submit_download(DownloadRequest(url="https://example.com/fast.mp4", kind=JobKind.VIDEO))
        for _ in range(40):
            cur = await manager.get_job(job.job_id)
            if cur and cur.status == JobStatus.DONE:
                break
            await __import__("asyncio").sleep(0.05)
        cur = await manager.get_job(job.job_id)
        assert cur is not None
        assert cur.status == JobStatus.DONE
        assert cur.filename == "sample.mp4"

        # 2. Cancellation
        slow_job = await manager.submit_download(DownloadRequest(url="https://example.com/slow.mp4", kind=JobKind.VIDEO))
        await __import__("asyncio").sleep(0.1)
        await manager.cancel_job(slow_job.job_id)
        for _ in range(40):
            cur2 = await manager.get_job(slow_job.job_id)
            if cur2 and cur2.status == JobStatus.CANCELLED:
                break
            await __import__("asyncio").sleep(0.05)
        cur2 = await manager.get_job(slow_job.job_id)
        assert cur2 is not None
        assert cur2.status == JobStatus.CANCELLED

        # 3. Batch ZIP creation
        batch_ids, zip_id = await manager.submit_batch(
            BatchDownloadRequest(
                items=[
                    BatchItem(url="https://example.com/a.mp4", title="Item A"),
                    BatchItem(url="https://example.com/b.mp4", title="Item B"),
                    BatchItem(url="https://example.com/c.mp4", title="Item C"),
                ],
                kind="video",
                as_zip=True,
                playlist_title="Test Bundle",
            )
        )
        assert len(batch_ids) == 3 and zip_id is not None
        for _ in range(60):
            zcur = await manager.get_job(zip_id)
            if zcur and zcur.status in (JobStatus.DONE, JobStatus.ERROR):
                break
            await __import__("asyncio").sleep(0.05)
        zcur = await manager.get_job(zip_id)
        assert zcur is not None and zcur.status == JobStatus.DONE
        assert zcur.filename == "Test Bundle.zip"
    finally:
        await manager.shutdown()


def test_api_health_ssrf_and_dmca_report(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("DOWNLOAD_DIR", str(tmp_path / "downloads"))
    monkeypatch.setenv("DB_PATH", str(tmp_path / "api.db"))
    from app.core.config import get_settings
    get_settings.cache_clear()

    app = create_app()
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "ok"
        assert "ytdlp_version" in body

        # SSRF blocked on /api/info
        for ssrf_url in ["http://127.0.0.1/test", "http://169.254.169.254/latest/meta-data/"]:
            bad = client.post("/api/info", json={"url": ssrf_url})
            assert bad.status_code == 400
            assert bad.json()["code"] == "SSRF_BLOCKED"

        # DMCA report endpoint
        rep = client.post(
            "/api/report",
            json={
                "name": "Jane Doe",
                "email": "jane@example.com",
                "infringing_url": "https://example.com/video/123",
                "original_work_description": "Original copyrighted documentary footage owned by Studio X.",
                "sworn_statement": True,
            },
        )
        assert rep.status_code == 200
        assert rep.json()["status"] == "received"
        assert rep.json()["report_id"]


@pytest.mark.parametrize(
    "title,ext",
    [
        ("Hot Track 🔥🎵💯", "mp3"),
        ("मेरा नया गाना 🎬", "mp3"),
        ("বাংলা ভিডিও ও গান ❤️", "mp4"),
        ("中文测试视频 2026 🚀", "zip"),
    ],
)
def test_file_route_unicode_titles_and_content_length(tmp_path: Path, monkeypatch, title: str, ext: str):
    dl_dir = tmp_path / "downloads"
    monkeypatch.setenv("DOWNLOAD_DIR", str(dl_dir))
    monkeypatch.setenv("DB_PATH", str(tmp_path / "unicode.db"))
    from app.core.config import get_settings
    get_settings.cache_clear()

    app = create_app()
    with TestClient(app) as client:
        job_id = f"unicode-{ext}-{abs(hash(title))}"
        job_dir = dl_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        filename = f"{title}.{ext}"
        payload = b"GrabItBinaryPayload" * 700  # ~13.3 KB
        file_path = job_dir / filename
        file_path.write_bytes(payload)

        now = datetime.now(timezone.utc)
        job = JobRecord(
            job_id=job_id,
            url="https://example.com/media",
            kind=JobKind.ZIP if ext == "zip" else (JobKind.AUDIO if ext == "mp3" else JobKind.VIDEO),
            status=JobStatus.DONE,
            progress=100.0,
            title=title,
            filename=filename,
            file_path=str(file_path),
            file_size=len(payload),
            mime_type="application/octet-stream",
            created_at=now,
            updated_at=now,
        )
        __import__("asyncio").run(app.state.job_manager.store.create_job(job))

        # HEAD check
        head_resp = client.head(f"/api/file/{job_id}")
        assert head_resp.status_code == 200
        assert int(head_resp.headers["content-length"]) == len(payload)
        cd = head_resp.headers["content-disposition"]
        cd.encode("latin-1")
        assert "attachment; filename=\"" in cd
        assert "filename*=UTF-8''" in cd

        # GET check
        get_resp = client.get(f"/api/file/{job_id}")
        assert get_resp.status_code == 200
        assert int(get_resp.headers["content-length"]) == len(payload)
        assert get_resp.content == payload


def test_unhandled_exception_returns_json_without_attachment_header(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("DOWNLOAD_DIR", str(tmp_path / "downloads"))
    monkeypatch.setenv("DB_PATH", str(tmp_path / "err.db"))
    from app.core.config import get_settings
    get_settings.cache_clear()

    app = create_app()

    async def boom(*_args, **_kwargs):
        raise RuntimeError("Simulated unexpected crash")

    with TestClient(app, raise_server_exceptions=False) as client:
        monkeypatch.setattr(app.state.job_manager, "get_job", boom)
        resp = client.get("/api/file/any-job-id")
        assert resp.status_code == 500
        assert resp.headers.get("content-disposition") is None
        data = resp.json()
        assert data["code"] == "INTERNAL_ERROR"
        assert "message" in data


@pytest.mark.asyncio
async def test_adaptive_weighted_concurrency(tmp_path: Path, monkeypatch):
    dl_dir = tmp_path / "downloads"
    db_path = tmp_path / "adaptive.db"
    settings = Settings(DOWNLOAD_DIR=str(dl_dir), DB_PATH=str(db_path), MAX_CONCURRENT_JOBS=2)
    store = SQLiteJobStore(db_path)
    manager = JobManager(store=store, settings=settings)
    await manager.startup()

    monkeypatch.setattr("app.services.job_manager.validate_url_with_redirects", lambda u, blocked_domains=None: u)

    import threading
    lock = threading.Lock()
    state = {"active": 0, "peak": 0}

    def fake_exec(req, workdir, settings, cookie_path, cancel_event, on_progress):
        workdir.mkdir(parents=True, exist_ok=True)
        with lock:
            state["active"] += 1
            state["peak"] = max(state["peak"], state["active"])
        time.sleep(0.15)
        with lock:
            state["active"] -= 1
        out = workdir / "out.mp4"
        out.write_bytes(b"ok")
        return out, "out.mp4", "video/mp4"

    monkeypatch.setattr("app.services.job_manager.execute_download_job", fake_exec)

    try:
        # 1. Two light jobs (audio / short 720p video) should run concurrently (peak == 2)
        j1 = await manager.submit_download(DownloadRequest(url="https://example.com/a", kind=JobKind.AUDIO))
        j2 = await manager.submit_download(
            DownloadRequest(url="https://example.com/b", kind=JobKind.VIDEO, height=720, duration_hint=120)
        )
        for _ in range(40):
            s1 = await manager.get_job(j1.job_id)
            s2 = await manager.get_job(j2.job_id)
            if s1 and s2 and s1.status == JobStatus.DONE and s2.status == JobStatus.DONE:
                break
            await __import__("asyncio").sleep(0.05)
        assert state["peak"] == 2

        # 2. Heavy job (1080p / >15m) should run exclusively (peak == 1) while light job waits
        state["peak"] = 0
        h1 = await manager.submit_download(
            DownloadRequest(url="https://example.com/h", kind=JobKind.VIDEO, height=1080, duration_hint=3600)
        )
        l1 = await manager.submit_download(DownloadRequest(url="https://example.com/l", kind=JobKind.AUDIO))
        for _ in range(60):
            sh = await manager.get_job(h1.job_id)
            sl = await manager.get_job(l1.job_id)
            if sh and sl and sh.status == JobStatus.DONE and sl.status == JobStatus.DONE:
                break
            await __import__("asyncio").sleep(0.05)
        assert state["peak"] == 1
    finally:
        await manager.shutdown()
