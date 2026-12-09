from enum import Enum
from typing import Optional


class ErrorCode(str, Enum):
    INVALID_URL = "INVALID_URL"
    UNSUPPORTED_SITE = "UNSUPPORTED_SITE"
    PRIVATE_OR_LOGIN_REQUIRED = "PRIVATE_OR_LOGIN_REQUIRED"
    GEO_BLOCKED = "GEO_BLOCKED"
    AGE_RESTRICTED = "AGE_RESTRICTED"
    LIVE_STREAM_UNSUPPORTED = "LIVE_STREAM_UNSUPPORTED"
    DRM_PROTECTED = "DRM_PROTECTED"
    TOO_LONG = "TOO_LONG"
    TOO_LARGE = "TOO_LARGE"
    RATE_LIMITED = "RATE_LIMITED"
    SSRF_BLOCKED = "SSRF_BLOCKED"
    DOMAIN_BLOCKED = "DOMAIN_BLOCKED"
    NOT_FOUND = "NOT_FOUND"
    JOB_CANCELLED = "JOB_CANCELLED"
    DOWNLOAD_FAILED = "DOWNLOAD_FAILED"
    NETWORK_ERROR = "NETWORK_ERROR"
    INTERNAL_ERROR = "INTERNAL_ERROR"


class AppError(Exception):
    def __init__(
        self,
        code: ErrorCode,
        message: str,
        status_code: int = 400,
        detail: Optional[str] = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.detail = detail


def classify_ytdlp_error(exc: Exception) -> AppError:
    if isinstance(exc, AppError):
        return exc

    msg = str(exc).lower()

    if "drm" in msg or "widevine" in msg or "fairplay" in msg or "playready" in msg:
        return AppError(
            ErrorCode.DRM_PROTECTED,
            "This media is protected by DRM and cannot be downloaded.",
            status_code=422,
        )
    if "live stream" in msg or "is live" in msg or "live event" in msg or "live_stream" in msg:
        return AppError(
            ErrorCode.LIVE_STREAM_UNSUPPORTED,
            "Live streams are not supported. Wait until the broadcast ends and try again.",
            status_code=422,
        )
    if "geo" in msg or "not available in your country" in msg or "blocked it in your country" in msg:
        return AppError(
            ErrorCode.GEO_BLOCKED,
            "This video is geo-blocked and unavailable from the server's region.",
            status_code=422,
        )
    if "sign in to confirm your age" in msg or "age-restricted" in msg or "age restricted" in msg:
        return AppError(
            ErrorCode.AGE_RESTRICTED,
            "This video is age-restricted and requires authenticated cookies.",
            status_code=422,
        )
    if (
        "private video" in msg
        or "video is private" in msg
        or "sign in" in msg
        or "login" in msg
        or "members-only" in msg
        or "authentication" in msg
        or "cookies" in msg
        or "confirm you’re not a bot" in msg
        or "confirm you're not a bot" in msg
        or "page needs to be reloaded" in msg
        or "po token" in msg
    ):
        return AppError(
            ErrorCode.PRIVATE_OR_LOGIN_REQUIRED,
            "This video is private, or the platform requested login/verification for this server IP.",
            status_code=422,
        )
    if "unsupported url" in msg or "no suitable extractor" in msg:
        return AppError(
            ErrorCode.UNSUPPORTED_SITE,
            "This website or link format is not supported.",
            status_code=422,
        )
    if "http error 429" in msg or "too many requests" in msg:
        return AppError(
            ErrorCode.RATE_LIMITED,
            "The source platform rate-limited this request. Please wait a moment and try again.",
            status_code=429,
        )
    if "http error 404" in msg or "video unavailable" in msg or "not exist" in msg:
        return AppError(
            ErrorCode.NOT_FOUND,
            "This video could not be found or has been removed.",
            status_code=404,
        )
    if "timed out" in msg or "connection" in msg or "name or service not known" in msg or "failed to resolve" in msg:
        return AppError(
            ErrorCode.NETWORK_ERROR,
            "Network error while contacting the video host. Please try again.",
            status_code=502,
        )
    if "cancelled" in msg or "canceled" in msg:
        return AppError(
            ErrorCode.JOB_CANCELLED,
            "Download was cancelled.",
            status_code=499,
        )

    return AppError(
        ErrorCode.DOWNLOAD_FAILED,
        "Could not process this video. Please verify the link or try another format.",
        status_code=422,
        detail=str(exc)[:300],
    )
