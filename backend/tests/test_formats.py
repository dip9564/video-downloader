import pytest

from app.core.errors import ErrorCode, classify_ytdlp_error
from app.services.ytdlp_service import normalize_info, normalize_video_formats


def test_normalize_video_formats_dedups_by_height():
    raw_formats = [
        {"format_id": "137", "vcodec": "avc1", "acodec": "none", "height": 1080, "width": 1920, "ext": "mp4", "fps": 30, "tbr": 2500},
        {"format_id": "299", "vcodec": "avc1", "acodec": "none", "height": 1080, "width": 1920, "ext": "mp4", "fps": 60, "tbr": 4200},
        {"format_id": "248", "vcodec": "vp9", "acodec": "none", "height": 1080, "width": 1920, "ext": "webm", "fps": 30, "tbr": 2100},
        {"format_id": "22", "vcodec": "avc1", "acodec": "mp4a", "height": 720, "width": 1280, "ext": "mp4", "fps": 30, "filesize": 12_000_000},
        {"format_id": "140", "vcodec": "none", "acodec": "mp4a", "ext": "m4a", "abr": 128},
    ]

    mp4_opts = normalize_video_formats(raw_formats, duration=60.0, target_ext="mp4")
    heights = [o.height for o in mp4_opts]
    assert heights == [1080, 720]
    assert mp4_opts[0].format_id == "299"  # prefers higher fps/tbr mp4
    assert mp4_opts[0].filesize_approx is not None
    assert mp4_opts[1].filesize_approx == 12_000_000

    webm_opts = normalize_video_formats(raw_formats, duration=60.0, target_ext="webm")
    assert len(webm_opts) == 1
    assert webm_opts[0].format_id == "248"


def test_normalize_playlist_caps_entries():
    raw_info = {
        "_type": "playlist",
        "id": "PL123",
        "title": "Sample Playlist",
        "extractor": "youtube:tab",
        "entries": [
            {"id": f"vid{i}", "title": f"Video {i}", "url": f"vid{i}", "duration": 30}
            for i in range(10)
        ],
    }
    res = normalize_info(raw_info, "https://www.youtube.com/playlist?list=PL123", max_playlist_items=4)
    assert res.is_playlist is True
    assert res.playlist_count == 10
    assert len(res.playlist_entries) == 4
    assert res.playlist_entries[0].url == "https://www.youtube.com/watch?v=vid0"


def test_classify_ytdlp_errors():
    assert classify_ytdlp_error(Exception("This video is private")).code == ErrorCode.PRIVATE_OR_LOGIN_REQUIRED
    assert classify_ytdlp_error(Exception("Video unavailable in your country due to geo restriction")).code == ErrorCode.GEO_BLOCKED
    assert classify_ytdlp_error(Exception("Sign in to confirm your age")).code == ErrorCode.AGE_RESTRICTED
    assert classify_ytdlp_error(Exception("This live event will begin in 2 hours (is live)")).code == ErrorCode.LIVE_STREAM_UNSUPPORTED
    assert classify_ytdlp_error(Exception("DRM protected content")).code == ErrorCode.DRM_PROTECTED
    assert classify_ytdlp_error(Exception("ERROR: Unsupported URL: https://foo.bar")).code == ErrorCode.UNSUPPORTED_SITE
    assert classify_ytdlp_error(Exception("HTTP Error 429: Too Many Requests")).code == ErrorCode.RATE_LIMITED
