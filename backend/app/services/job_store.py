import asyncio
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
import uuid

import aiosqlite

from app.models.schemas import JobKind, JobRecord, JobStatus


class JobStore(ABC):
    """Abstract job persistence interface (swappable for Redis/Postgres)."""

    @abstractmethod
    async def init(self) -> None:
        ...

    @abstractmethod
    async def create_job(self, job: JobRecord) -> None:
        ...

    @abstractmethod
    async def get_job(self, job_id: str) -> Optional[JobRecord]:
        ...

    @abstractmethod
    async def update_job(self, job: JobRecord) -> None:
        ...

    @abstractmethod
    async def list_expired_jobs(self, cutoff: datetime) -> List[JobRecord]:
        ...

    @abstractmethod
    async def delete_job(self, job_id: str) -> None:
        ...

    @abstractmethod
    async def mark_interrupted_jobs(self) -> int:
        ...

    @abstractmethod
    async def save_dmca_report(
        self,
        name: str,
        email: str,
        infringing_url: str,
        original_work_description: str,
        sworn_statement: bool,
    ) -> str:
        ...


class SQLiteJobStore(JobStore):
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._write_lock = asyncio.Lock()

    async def _connect(self) -> aiosqlite.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = await aiosqlite.connect(str(self.db_path), timeout=30.0)
        conn.row_factory = aiosqlite.Row
        await conn.execute("PRAGMA busy_timeout=10000;")
        return conn

    async def init(self) -> None:
        async with self._write_lock:
            conn = await self._connect()
            try:
                await conn.execute("PRAGMA journal_mode=WAL;")
                await conn.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    job_id TEXT PRIMARY KEY,
                    url TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    status TEXT NOT NULL,
                    progress REAL NOT NULL DEFAULT 0.0,
                    speed REAL,
                    eta INTEGER,
                    downloaded_bytes INTEGER,
                    total_bytes INTEGER,
                    title TEXT,
                    thumbnail TEXT,
                    filename TEXT,
                    file_path TEXT,
                    file_size INTEGER,
                    mime_type TEXT,
                    error_code TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
                )
                await conn.execute(
                    """
                CREATE TABLE IF NOT EXISTS dmca_reports (
                    report_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL,
                    infringing_url TEXT NOT NULL,
                    original_work_description TEXT NOT NULL,
                    sworn_statement INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
                )
                await conn.commit()
            finally:
                await conn.close()

    @staticmethod
    def _row_to_job(row: aiosqlite.Row) -> JobRecord:
        return JobRecord(
            job_id=row["job_id"],
            url=row["url"],
            kind=JobKind(row["kind"]),
            status=JobStatus(row["status"]),
            progress=row["progress"],
            speed=row["speed"],
            eta=row["eta"],
            downloaded_bytes=row["downloaded_bytes"],
            total_bytes=row["total_bytes"],
            title=row["title"],
            thumbnail=row["thumbnail"],
            filename=row["filename"],
            file_path=row["file_path"],
            file_size=row["file_size"],
            mime_type=row["mime_type"],
            error_code=row["error_code"],
            error_message=row["error_message"],
            created_at=datetime.fromisoformat(row["created_at"]),
            updated_at=datetime.fromisoformat(row["updated_at"]),
        )

    async def create_job(self, job: JobRecord) -> None:
        async with self._write_lock:
            conn = await self._connect()
            try:
                await conn.execute(
                    """
                    INSERT INTO jobs (
                        job_id, url, kind, status, progress, speed, eta,
                        downloaded_bytes, total_bytes, title, thumbnail,
                        filename, file_path, file_size, mime_type,
                        error_code, error_message, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        job.job_id,
                        job.url,
                        job.kind.value,
                        job.status.value,
                        job.progress,
                        job.speed,
                        job.eta,
                        job.downloaded_bytes,
                        job.total_bytes,
                        job.title,
                        job.thumbnail,
                        job.filename,
                        job.file_path,
                        job.file_size,
                        job.mime_type,
                        job.error_code,
                        job.error_message,
                        job.created_at.isoformat(),
                        job.updated_at.isoformat(),
                    ),
                )
                await conn.commit()
            finally:
                await conn.close()

    async def get_job(self, job_id: str) -> Optional[JobRecord]:
        conn = await self._connect()
        try:
            cursor = await conn.execute("SELECT * FROM jobs WHERE job_id = ?", (job_id,))
            row = await cursor.fetchone()
            return self._row_to_job(row) if row else None
        finally:
            await conn.close()

    async def update_job(self, job: JobRecord) -> None:
        async with self._write_lock:
            conn = await self._connect()
            try:
                await conn.execute(
                    """
                    UPDATE jobs SET
                        status = ?, progress = ?, speed = ?, eta = ?,
                        downloaded_bytes = ?, total_bytes = ?, title = ?, thumbnail = ?,
                        filename = ?, file_path = ?, file_size = ?, mime_type = ?,
                        error_code = ?, error_message = ?, updated_at = ?
                    WHERE job_id = ?
                    """,
                    (
                        job.status.value,
                        job.progress,
                        job.speed,
                        job.eta,
                        job.downloaded_bytes,
                        job.total_bytes,
                        job.title,
                        job.thumbnail,
                        job.filename,
                        job.file_path,
                        job.file_size,
                        job.mime_type,
                        job.error_code,
                        job.error_message,
                        job.updated_at.isoformat(),
                        job.job_id,
                    ),
                )
                await conn.commit()
            finally:
                await conn.close()

    async def list_expired_jobs(self, cutoff: datetime) -> List[JobRecord]:
        conn = await self._connect()
        try:
            cursor = await conn.execute(
                "SELECT * FROM jobs WHERE updated_at < ?",
                (cutoff.isoformat(),),
            )
            rows = await cursor.fetchall()
            return [self._row_to_job(r) for r in rows]
        finally:
            await conn.close()

    async def delete_job(self, job_id: str) -> None:
        async with self._write_lock:
            conn = await self._connect()
            try:
                await conn.execute("DELETE FROM jobs WHERE job_id = ?", (job_id,))
                await conn.commit()
            finally:
                await conn.close()

    async def mark_interrupted_jobs(self) -> int:
        now = datetime.now(timezone.utc).isoformat()
        async with self._write_lock:
            conn = await self._connect()
            try:
                cursor = await conn.execute(
                    """
                    UPDATE jobs SET
                        status = ?,
                        error_code = 'INTERNAL_ERROR',
                        error_message = 'Server restarted while job was in progress. Please retry.',
                        updated_at = ?
                    WHERE status IN (?, ?, ?, ?)
                    """,
                    (
                        JobStatus.ERROR.value,
                        now,
                        JobStatus.QUEUED.value,
                        JobStatus.DOWNLOADING.value,
                        JobStatus.MERGING.value,
                        JobStatus.CONVERTING.value,
                    ),
                )
                await conn.commit()
                return cursor.rowcount or 0
            finally:
                await conn.close()

    async def save_dmca_report(
        self,
        name: str,
        email: str,
        infringing_url: str,
        original_work_description: str,
        sworn_statement: bool,
    ) -> str:
        report_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        async with self._write_lock:
            conn = await self._connect()
            try:
                await conn.execute(
                    """
                    INSERT INTO dmca_reports (
                        report_id, name, email, infringing_url,
                        original_work_description, sworn_statement, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        report_id,
                        name,
                        email,
                        infringing_url,
                        original_work_description,
                        1 if sworn_statement else 0,
                        now,
                    ),
                )
                await conn.commit()
                return report_id
            finally:
                await conn.close()
