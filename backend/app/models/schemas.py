from datetime import datetime
from enum import Enum
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


class JobKind(str, Enum):
    VIDEO = "video"
    AUDIO = "audio"
    THUMBNAIL = "thumbnail"
    GIF = "gif"
    ZIP = "zip"


class JobStatus(str, Enum):
    QUEUED = "queued"
    DOWNLOADING = "downloading"
    MERGING = "merging"
    CONVERTING = "converting"
    DONE = "done"
    ERROR = "error"
    CANCELLED = "cancelled"


class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    ytdlp_version: str
    ffmpeg_available: bool
    ffmpeg_version: Optional[str] = None


class InfoRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)


class VideoFormatOption(BaseModel):
    format_id: str
    height: int
    width: Optional[int] = None
    label: str
    ext: str
    fps: Optional[float] = None
    filesize_approx: Optional[int] = None
    has_audio: bool = False
    vcodec: Optional[str] = None


class PlaylistEntry(BaseModel):
    id: str
    index: int
    title: str
    url: str
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    uploader: Optional[str] = None


class InfoResponse(BaseModel):
    id: str
    url: str
    title: str
    uploader: Optional[str] = None
    duration: Optional[float] = None
    view_count: Optional[int] = None
    thumbnail: Optional[str] = None
    extractor: str
    webpage_url: str
    is_playlist: bool = False
    playlist_count: int = 0
    playlist_entries: List[PlaylistEntry] = Field(default_factory=list)
    video_formats: List[VideoFormatOption] = Field(default_factory=list)
    webm_formats: List[VideoFormatOption] = Field(default_factory=list)
    audio_bitrates: List[int] = Field(default_factory=lambda: [128, 192, 320])


class DownloadRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)
    kind: JobKind = JobKind.VIDEO
    format_id: Optional[str] = None
    height: Optional[int] = Field(default=None, ge=144, le=4320)
    ext: Optional[Literal["mp4", "webm", "mp3", "m4a", "opus", "jpg", "gif"]] = None
    audio_bitrate: Optional[Literal[128, 192, 320]] = 192
    trim_start: Optional[float] = Field(default=None, ge=0)
    trim_end: Optional[float] = Field(default=None, gt=0)
    duration_hint: Optional[float] = Field(default=None, ge=0)
    title_hint: Optional[str] = Field(default=None, max_length=200)
    thumbnail_hint: Optional[str] = Field(default=None, max_length=2048)

    @model_validator(mode="after")
    def check_trim_range(self) -> "DownloadRequest":
        if self.trim_start is not None and self.trim_end is not None:
            if self.trim_end <= self.trim_start:
                raise ValueError("trim_end must be greater than trim_start")
        return self


class DownloadResponse(BaseModel):
    job_id: str


class BatchItem(BaseModel):
    url: str = Field(..., min_length=4, max_length=2048)
    title: Optional[str] = None


class BatchDownloadRequest(BaseModel):
    items: List[BatchItem] = Field(..., min_length=1, max_length=25)
    kind: Literal["video", "audio"] = "video"
    height: Optional[int] = Field(default=720, ge=144, le=4320)
    ext: Optional[Literal["mp4", "webm", "mp3", "m4a", "opus"]] = None
    audio_bitrate: Optional[Literal[128, 192, 320]] = 192
    as_zip: bool = False
    playlist_title: Optional[str] = "playlist"


class BatchDownloadResponse(BaseModel):
    job_ids: List[str]
    zip_job_id: Optional[str] = None


class JobRecord(BaseModel):
    job_id: str
    url: str
    kind: JobKind
    status: JobStatus = JobStatus.QUEUED
    progress: float = 0.0
    speed: Optional[float] = None
    eta: Optional[int] = None
    downloaded_bytes: Optional[int] = None
    total_bytes: Optional[int] = None
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    filename: Optional[str] = None
    file_path: Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class JobPublic(BaseModel):
    job_id: str
    url: str
    kind: JobKind
    status: JobStatus
    progress: float
    speed: Optional[float] = None
    eta: Optional[int] = None
    downloaded_bytes: Optional[int] = None
    total_bytes: Optional[int] = None
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    filename: Optional[str] = None
    file_size: Optional[int] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_record(cls, r: JobRecord) -> "JobPublic":
        return cls(
            job_id=r.job_id,
            url=r.url,
            kind=r.kind,
            status=r.status,
            progress=r.progress,
            speed=r.speed,
            eta=r.eta,
            downloaded_bytes=r.downloaded_bytes,
            total_bytes=r.total_bytes,
            title=r.title,
            thumbnail=r.thumbnail,
            filename=r.filename,
            file_size=r.file_size,
            error_code=r.error_code,
            error_message=r.error_message,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )


class DMCAReportRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=200)
    infringing_url: str = Field(..., min_length=4, max_length=2048)
    original_work_description: str = Field(..., min_length=10, max_length=2000)
    sworn_statement: bool

    @model_validator(mode="after")
    def validate_fields(self) -> "DMCAReportRequest":
        if "@" not in self.email or "." not in self.email.split("@")[-1]:
            raise ValueError("Valid email address is required")
        if not self.sworn_statement:
            raise ValueError("Sworn good-faith statement must be confirmed")
        return self


class DMCAReportResponse(BaseModel):
    report_id: str
    status: str = "received"
    message: str
