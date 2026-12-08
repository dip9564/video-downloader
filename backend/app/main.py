import logging
import subprocess
import sys
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api.routes import limiter, router
from app.core.config import get_settings
from app.core.errors import AppError, ErrorCode
from app.core.logging import request_id_ctx, setup_logging
from app.services.job_manager import JobManager
from app.services.job_store import SQLiteJobStore
from app.services.ytdlp_service import prepare_cookies_file

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    setup_logging(settings.LOG_LEVEL)

    if settings.AUTO_UPDATE_YTDLP:
        try:
            logger.info("AUTO_UPDATE_YTDLP enabled; updating yt-dlp...")
            subprocess.run(
                [sys.executable, "-m", "pip", "install", "-U", "yt-dlp"],
                check=False,
                capture_output=True,
                timeout=60,
            )
        except Exception as exc:
            logger.warning("yt-dlp auto-update failed: %s", exc)

    cookie_path = prepare_cookies_file(settings)
    store = SQLiteJobStore(settings.db_file_path)
    job_manager = JobManager(store=store, settings=settings, cookie_path=cookie_path)

    app.state.cookie_path = cookie_path
    app.state.job_manager = job_manager

    await job_manager.startup()
    logger.info("%s backend started.", settings.APP_NAME)
    try:
        yield
    finally:
        await job_manager.shutdown()
        logger.info("%s backend stopped.", settings.APP_NAME)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=f"{settings.APP_NAME} API",
        version=settings.APP_VERSION,
        lifespan=lifespan,
    )

    app.state.limiter = limiter

    @app.middleware("http")
    async def request_context_and_security_headers(request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        token = request_id_ctx.set(req_id)
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.exception("Unhandled server exception: %s", exc)
            response = JSONResponse(
                status_code=500,
                content={
                    "code": ErrorCode.INTERNAL_ERROR.value,
                    "message": "An unexpected server error occurred. Please try again.",
                },
            )
        finally:
            request_id_ctx.reset(token)

        if response.status_code >= 400 and "content-disposition" in response.headers:
            del response.headers["content-disposition"]

        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response

    app.add_middleware(SlowAPIMiddleware)

    cors_kwargs = {
        "allow_origins": settings.allowed_origins_list,
        "allow_credentials": False,
        "allow_methods": ["GET", "POST", "HEAD", "OPTIONS"],
        "allow_headers": ["Content-Type", "Accept", "Range", "X-Request-ID"],
        "expose_headers": ["Content-Disposition", "Content-Length", "Content-Range", "Accept-Ranges", "X-Request-ID"],
    }
    if settings.ALLOWED_ORIGIN_REGEX.strip():
        cors_kwargs["allow_origin_regex"] = settings.ALLOWED_ORIGIN_REGEX.strip()

    app.add_middleware(CORSMiddleware, **cors_kwargs)

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"code": exc.code.value, "message": exc.message},
        )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(_request: Request, _exc: RateLimitExceeded) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            content={
                "code": ErrorCode.RATE_LIMITED.value,
                "message": "Too many requests. Please slow down and try again shortly.",
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        first_err = exc.errors()[0]["msg"] if exc.errors() else "Invalid request payload."
        return JSONResponse(
            status_code=422,
            content={"code": ErrorCode.INVALID_URL.value, "message": first_err},
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server exception: %s", exc)
        return JSONResponse(
            status_code=500,
            content={
                "code": ErrorCode.INTERNAL_ERROR.value,
                "message": "An unexpected server error occurred. Please try again.",
            },
        )

    app.include_router(router)
    return app


app = create_app()
