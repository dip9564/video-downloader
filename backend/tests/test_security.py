from pathlib import Path
import pytest

from app.core.errors import AppError, ErrorCode
from app.core.security import (
    ascii_fallback_filename,
    build_content_disposition,
    safe_join,
    sanitize_filename,
    sanitize_full_filename,
    validate_url_syntax_and_ssrf,
    validate_url_with_redirects,
)


def test_blocks_non_http_schemes():
    for bad in ["file:///etc/passwd", "ftp://example.com/a.mp4", "javascript:alert(1)", "not-a-url"]:
        with pytest.raises(AppError) as exc:
            validate_url_syntax_and_ssrf(bad)
        assert exc.value.code == ErrorCode.INVALID_URL


def test_blocks_loopback_and_metadata_ips():
    blocked_urls = [
        "http://127.0.0.1/video.mp4",
        "http://127.0.0.1:8000/api/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1/internal",
        "http://192.168.1.10/media",
        "http://172.16.0.5/media",
        "http://[::1]/test",
        "http://localhost/test",
        "http://metadata.google.internal/computeMetadata/v1/",
    ]
    for url in blocked_urls:
        with pytest.raises(AppError) as exc:
            validate_url_syntax_and_ssrf(url)
        assert exc.value.code == ErrorCode.SSRF_BLOCKED, f"Expected SSRF_BLOCKED for {url}, got {exc.value.code}"


def test_blocks_dns_resolving_to_private_ip(monkeypatch):
    def fake_getaddrinfo(host, port, type=0):
        return [(2, 1, 6, "", ("127.0.0.1", 0))]

    monkeypatch.setattr("socket.getaddrinfo", fake_getaddrinfo)
    with pytest.raises(AppError) as exc:
        validate_url_syntax_and_ssrf("https://evil-rebind.example.com/video")
    assert exc.value.code == ErrorCode.SSRF_BLOCKED


def test_allows_public_ip_and_blocks_drm_domains(monkeypatch):
    def fake_getaddrinfo(host, port, type=0):
        return [(2, 1, 6, "", ("93.184.216.34", 0))]

    monkeypatch.setattr("socket.getaddrinfo", fake_getaddrinfo)
    ok = validate_url_syntax_and_ssrf(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        blocked_domains=["netflix.com", "spotify.com"],
    )
    assert ok.startswith("https://")

    with pytest.raises(AppError) as exc:
        validate_url_syntax_and_ssrf(
            "https://www.netflix.com/title/12345",
            blocked_domains=["netflix.com", "spotify.com"],
        )
    assert exc.value.code == ErrorCode.DOMAIN_BLOCKED


def test_sanitize_filename_and_safe_join(tmp_path: Path):
    assert sanitize_filename("../../etc/passwd") == "etc_passwd"
    assert sanitize_filename('My Video: "Test" | 4K?') == "My Video_ _Test_ _ 4K"
    assert sanitize_filename("   ...   ") == "grabit_download"
    assert len(sanitize_full_filename("A" * 200 + ".mp4", max_length=120)) <= 120

    joined = safe_join(tmp_path, "../../evil/video.mp4")
    assert joined == (tmp_path / "video.mp4").resolve()


def test_content_disposition_ascii_fallback_and_rfc5987():
    header = build_content_disposition("🔥🔥🔥.mp3")
    header.encode("latin-1")  # Must never raise UnicodeEncodeError
    assert 'filename="grabit_download.mp3"' in header
    assert "filename*=UTF-8''" in header
    assert ascii_fallback_filename('Hello /\\:*?"<>| 🔥 世界.mp4').endswith(".mp4")


def test_validate_url_with_redirects_blocks_evil_hop_and_keeps_original(monkeypatch):
    import httpx
    from app.core import security

    monkeypatch.setattr(security, "validate_url_syntax_and_ssrf", lambda u, blocked_domains=None: _real_or_check(u, blocked_domains))

    def _real_or_check(u, blocked_domains=None):
        if "127.0.0.1" in u:
            raise AppError(ErrorCode.SSRF_BLOCKED, "blocked", status_code=400)
        return u

    class FakeResp:
        def __init__(self, status_code, location=None):
            self.status_code = status_code
            self.headers = {"location": location} if location else {}

    class FakeClientSafe:
        def __init__(self, **_kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *_args):
            pass
        def head(self, _url):
            return FakeResp(302, "https://www.facebook.com/login/?next=123")

    monkeypatch.setattr(httpx, "Client", FakeClientSafe)
    out = validate_url_with_redirects("https://www.facebook.com/share/v/abc123/")
    assert out == "https://www.facebook.com/share/v/abc123/"

    class FakeClientEvil(FakeClientSafe):
        def head(self, _url):
            return FakeResp(302, "http://127.0.0.1/admin")

    monkeypatch.setattr(httpx, "Client", FakeClientEvil)
    with pytest.raises(AppError) as exc:
        validate_url_with_redirects("https://example.com/redir")
    assert exc.value.code == ErrorCode.SSRF_BLOCKED
