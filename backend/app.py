import logging
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import parse_qs
from urllib.parse import urlparse

import yt_dlp
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool


ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
MAX_DURATION_SECONDS = 30 * 60
MAX_FILE_BYTES = 500 * 1024 * 1024
FORMATS = {
    "mp4_360": "bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/b[height<=360]/b",
    "mp4_720": "bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/b[height<=720]/b",
    "mp4_1080": "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/b[height<=1080]/b",
    "mp3": "ba/b",
}

limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="Personal Video Utility")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


class InfoRequest(BaseModel):
    url: str


def validate_youtube_url(url: str) -> str:
    try:
        parsed = urlparse(url)
        port = parsed.port
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Enter a valid YouTube video URL.") from exc
    host = (parsed.hostname or "").lower().rstrip(".")
    allowed = host == "youtube.com" or host.endswith(".youtube.com") or host == "youtu.be"
    if parsed.scheme != "https" or not allowed or parsed.username or parsed.password or port:
        raise HTTPException(status_code=400, detail="Enter a valid YouTube video URL.")
    if "list" in parse_qs(parsed.query):
        raise HTTPException(status_code=400, detail="Playlists are not supported. Use a single video URL.")
    return url


def ydl_options() -> dict:
    options = {"quiet": True, "no_warnings": True, "noplaylist": True}
    cookies = os.environ.get("YT_COOKIES_FILE")
    if cookies:
        options["cookiefile"] = cookies
    return options


def extract_info(url: str) -> dict:
    with yt_dlp.YoutubeDL(ydl_options()) as ydl:
        info = ydl.extract_info(url, download=False)
    if not info or info.get("_type") == "playlist" or info.get("entries"):
        raise HTTPException(status_code=400, detail="Playlists are not supported. Use a single video URL.")
    if info.get("duration") is not None and info["duration"] > MAX_DURATION_SECONDS:
        raise HTTPException(status_code=400, detail="Videos must be 30 minutes or shorter.")
    return info


def format_options() -> list[dict[str, str]]:
    return [
        {"id": "mp4_360", "label": "MP4 360p"},
        {"id": "mp4_720", "label": "MP4 720p"},
        {"id": "mp4_1080", "label": "MP4 1080p"},
        {"id": "mp3", "label": "MP3 audio"},
    ]


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/api/info")
@limiter.limit("10/minute")
async def video_info(request: Request, payload: InfoRequest):
    url = validate_youtube_url(payload.url)
    try:
        info = await run_in_threadpool(extract_info, url)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not fetch video information: {exc}") from exc
    return {
        "title": info.get("title") or "Untitled video",
        "thumbnail": info.get("thumbnail"),
        "duration": info.get("duration"),
        "formats": format_options(),
    }


def download_media(url: str, fmt: str, output_dir: str) -> None:
    options = ydl_options()
    options.update({
        "format": FORMATS[fmt],
        "outtmpl": str(Path(output_dir) / "download.%(ext)s"),
        "merge_output_format": "mp4",
        "max_filesize": MAX_FILE_BYTES,
    })
    if fmt == "mp3":
        options["postprocessors"] = [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": "mp3",
            "preferredquality": "192",
        }]
    with yt_dlp.YoutubeDL(options) as ydl:
        ydl.download([url])


@app.get("/api/download")
@limiter.limit("10/minute")
async def download(request: Request, url: str, format: str):
    url = validate_youtube_url(url)
    if format not in FORMATS:
        raise HTTPException(status_code=400, detail="Choose a supported format.")
    try:
        info = await run_in_threadpool(extract_info, url)
    except HTTPException:
        raise
    except Exception as exc:
        logging.exception("yt-dlp metadata extraction failed")
        error_lines = str(exc).splitlines()
        error_message = error_lines[0] if error_lines and error_lines[0] else exc.__class__.__name__
        raise HTTPException(status_code=502, detail=error_message) from exc
    title = re.sub(r"[^A-Za-z0-9._-]+", "_", info.get("title") or "video").strip("._")[:100] or "video"
    extension = "mp3" if format == "mp3" else "mp4"
    media_type = "audio/mpeg" if format == "mp3" else "video/mp4"
    temp_dir = tempfile.TemporaryDirectory()
    output_path = Path(temp_dir.name) / f"download.{extension}"
    try:
        await run_in_threadpool(download_media, url, format, temp_dir.name)
        if not output_path.is_file():
            raise RuntimeError("yt-dlp did not produce an output file.")
    except Exception as exc:
        logging.exception("yt-dlp download failed")
        temp_dir.cleanup()
        error_lines = str(exc).splitlines()
        error_message = error_lines[0] if error_lines and error_lines[0] else exc.__class__.__name__
        raise HTTPException(status_code=502, detail=error_message) from exc

    return FileResponse(
        output_path,
        media_type=media_type,
        filename=f"{title}.{extension}",
        background=BackgroundTask(temp_dir.cleanup),
    )


@app.get("/", include_in_schema=False)
async def home():
    return FileResponse(FRONTEND / "index.html")


@app.exception_handler(404)
async def not_found(request: Request, exc):
    page = FRONTEND / "pages" / "404.html"
    if page.exists():
        return FileResponse(page, status_code=404)
    return {"detail": "Not found"}


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")
