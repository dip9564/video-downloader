import ipaddress
import re
import socket
import unicodedata
from pathlib import Path
from typing import Iterable, Optional
from urllib.parse import quote, urljoin, urlparse

import httpx

from app.core.errors import AppError, ErrorCode

_METADATA_IPS = {
    ipaddress.ip_address("169.254.169.254"),
    ipaddress.ip_address("100.100.100.200"),
}

_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata.google.internal",
    "metadata",
}


def _is_disallowed_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped:
        ip_obj = ip_obj.ipv4_mapped

    if ip_obj in _METADATA_IPS:
        return True
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
        or not ip_obj.is_global
    )


def _check_host_ssrf(hostname: str) -> None:
    host_lower = hostname.strip().lower().rstrip(".")
    if not host_lower or host_lower in _BLOCKED_HOSTNAMES or host_lower.endswith(".localhost") or host_lower.endswith(".local"):
        raise AppError(
            ErrorCode.SSRF_BLOCKED,
            "Access to local or internal network addresses is not permitted.",
            status_code=400,
        )

    # Check literal IP first (handles IPv4, IPv6, and integer/hex variants rejected or parsed)
    clean_ip = host_lower.strip("[]")
    try:
        ip_obj = ipaddress.ip_address(clean_ip)
        if _is_disallowed_ip(ip_obj):
            raise AppError(
                ErrorCode.SSRF_BLOCKED,
                "Access to private, loopback, or metadata IP ranges is not permitted.",
                status_code=400,
            )
        return
    except ValueError:
        pass

    # Resolve DNS and check every returned IP
    try:
        addr_info = socket.getaddrinfo(host_lower, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise AppError(
            ErrorCode.INVALID_URL,
            "Could not resolve the website address. Please check the URL.",
            status_code=400,
            detail=str(exc),
        ) from exc

    if not addr_info:
        raise AppError(
            ErrorCode.INVALID_URL,
            "Could not resolve the website address.",
            status_code=400,
        )

    for entry in addr_info:
        ip_str = entry[4][0].split("%")[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError:
            continue
        if _is_disallowed_ip(ip_obj):
            raise AppError(
                ErrorCode.SSRF_BLOCKED,
                "Resolved IP address belongs to a restricted internal or metadata network.",
                status_code=400,
            )


def _check_blocked_domain(hostname: str, blocked_domains: Iterable[str]) -> None:
    host = hostname.strip().lower().rstrip(".")
    for domain in blocked_domains:
        d = domain.strip().lower().rstrip(".")
        if not d:
            continue
        if host == d or host.endswith(f".{d}"):
            raise AppError(
                ErrorCode.DOMAIN_BLOCKED,
                f"Downloads from {d} are not supported due to DRM/platform restrictions.",
                status_code=422,
            )


def validate_url_syntax_and_ssrf(
    url: str,
    blocked_domains: Optional[Iterable[str]] = None,
) -> str:
    raw = (url or "").strip()
    if not raw or len(raw) > 2048:
        raise AppError(ErrorCode.INVALID_URL, "Please enter a valid HTTP or HTTPS URL.", status_code=400)

    parsed = urlparse(raw)
    if parsed.scheme.lower() not in ("http", "https"):
        raise AppError(
            ErrorCode.INVALID_URL,
            "Only http:// and https:// URLs are supported.",
            status_code=400,
        )

    if not parsed.hostname:
        raise AppError(ErrorCode.INVALID_URL, "URL is missing a valid hostname.", status_code=400)

    if parsed.username or parsed.password:
        raise AppError(ErrorCode.INVALID_URL, "URLs containing credentials are not allowed.", status_code=400)

    _check_host_ssrf(parsed.hostname)
    if blocked_domains:
        _check_blocked_domain(parsed.hostname, blocked_domains)

    return raw


def validate_url_with_redirects(
    url: str,
    blocked_domains: Optional[Iterable[str]] = None,
    max_hops: int = 5,
    timeout: float = 5.0,
) -> str:
    original = validate_url_syntax_and_ssrf(url, blocked_domains=blocked_domains)
    current = original

    try:
        with httpx.Client(
            follow_redirects=False,
            timeout=timeout,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                )
            },
        ) as client:
            for _ in range(max_hops):
                try:
                    resp = client.head(current)
                except httpx.HTTPError:
                    # Network unreachable or server refuses HEAD; yt-dlp will handle or fail cleanly
                    return original

                if resp.status_code in (301, 302, 303, 307, 308):
                    location = resp.headers.get("location")
                    if not location:
                        return original
                    next_url = urljoin(current, location)
                    current = validate_url_syntax_and_ssrf(next_url, blocked_domains=blocked_domains)
                    continue
                return original
    except AppError:
        raise
    except Exception:
        return original

    return original


def sanitize_filename(name: str, max_length: int = 120) -> str:
    normalized = unicodedata.normalize("NFKC", name or "")
    # Replace path separators, forbidden filename chars, and control characters
    cleaned = re.sub(r"[\\/:*?\"<>|\x00-\x1f\x7f]+", "_", normalized)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ._")
    if not cleaned:
        cleaned = "grabit_download"
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length].rstrip(" ._")
    return cleaned or "grabit_download"


def sanitize_full_filename(filename: str, max_length: int = 120) -> str:
    p = Path(filename or "grabit_download")
    suffix = re.sub(r"[\\/:*?\"<>|\x00-\x1f\x7f\s]+", "", p.suffix)[:16]
    stem_budget = max(1, max_length - len(suffix))
    clean_stem = sanitize_filename(p.stem, max_length=stem_budget)
    return f"{clean_stem}{suffix}"


def ascii_fallback_filename(filename: str, max_length: int = 120) -> str:
    clean_full = sanitize_full_filename(filename, max_length=max_length)
    p = Path(clean_full)
    ascii_suffix = p.suffix.encode("ascii", "ignore").decode("ascii")
    ascii_stem = unicodedata.normalize("NFKD", p.stem).encode("ascii", "ignore").decode("ascii")
    ascii_stem = re.sub(r"[\\/:*?\"<>|;=\x00-\x1f\x7f]+", "_", ascii_stem)
    ascii_stem = re.sub(r"\s+", " ", ascii_stem).strip(" ._")
    if not ascii_stem:
        ascii_stem = "grabit_download"
    stem_budget = max(1, max_length - len(ascii_suffix))
    ascii_stem = ascii_stem[:stem_budget].rstrip(" ._") or "grabit_download"
    return f"{ascii_stem}{ascii_suffix}"


def build_content_disposition(filename: str, max_length: int = 120) -> str:
    """Build an ASCII-safe Content-Disposition header with RFC 5987 UTF-8 filename*."""
    clean_full = sanitize_full_filename(filename, max_length=max_length)
    ascii_name = ascii_fallback_filename(clean_full, max_length=max_length)
    utf8_encoded = quote(clean_full, encoding="utf-8", safe="")
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_encoded}"


def safe_join(base_dir: Path, filename: str) -> Path:
    resolved_base = base_dir.resolve()
    target = (resolved_base / Path(filename).name).resolve()
    if not target.is_relative_to(resolved_base):
        raise AppError(ErrorCode.INVALID_URL, "Invalid file path.", status_code=400)
    return target
