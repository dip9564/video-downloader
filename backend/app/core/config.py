from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "GrabIt"
    APP_VERSION: str = "1.0.0"

    # CORS
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    ALLOWED_ORIGIN_REGEX: str = ""

    # Storage & Cleanup
    DOWNLOAD_DIR: str = "/tmp/grabit_downloads"
    DB_PATH: str = "/tmp/grabit_downloads/grabit.db"
    FILE_TTL_MINUTES: int = Field(default=30, ge=1)

    # Limits & Concurrency
    MAX_DURATION_SECONDS: int = Field(default=10800, ge=60)
    MAX_FILESIZE_MB: int = Field(default=500, ge=10)
    MAX_PLAYLIST_ITEMS: int = Field(default=25, ge=1, le=100)
    MAX_CONCURRENT_JOBS: int = Field(default=2, ge=1, le=10)
    GIF_MAX_DURATION_SECONDS: int = Field(default=15, ge=1, le=30)

    # Rate limits (slowapi format)
    RATE_LIMIT_INFO: str = "20/minute"
    RATE_LIMIT_DOWNLOAD: str = "10/minute"

    # Safety
    BLOCKED_DOMAINS: str = (
        "netflix.com,primevideo.com,disneyplus.com,hotstar.com,"
        "jiohotstar.com,spotify.com,hulu.com,hbomax.com,max.com,"
        "appletv.apple.com,tv.apple.com,peacocktv.com,paramountplus.com"
    )

    # yt-dlp configuration
    YTDLP_COOKIES_B64: str = ""
    YTDLP_PROXY: str = ""
    AUTO_UPDATE_YTDLP: bool = False
    YTDLP_SOCKET_TIMEOUT: int = 20
    YTDLP_RETRIES: int = 3

    # Logging
    LOG_LEVEL: str = "INFO"

    @property
    def allowed_origins_list(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def blocked_domains_list(self) -> List[str]:
        return [d.strip().lower() for d in self.BLOCKED_DOMAINS.split(",") if d.strip()]

    @property
    def download_path(self) -> Path:
        return Path(self.DOWNLOAD_DIR).resolve()

    @property
    def db_file_path(self) -> Path:
        return Path(self.DB_PATH).resolve()

    @property
    def max_filesize_bytes(self) -> int:
        return self.MAX_FILESIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
