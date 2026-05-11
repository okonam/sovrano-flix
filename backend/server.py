"""
SovranoFlix — Backend API v2 (FastAPI)
Scans local video directory, caches durations, generates thumbnails, streams video.
"""

import os
import json
import hashlib
import random
import subprocess
from pathlib import Path
from datetime import datetime

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse, Response

# ── Config ──
VIDEO_ROOT = Path(r"X:\Safe Deeza")
THUMB_DIR = Path(__file__).parent / "thumbs"
CACHE_FILE = Path(__file__).parent / "duration_cache.json"
THUMB_DIR.mkdir(exist_ok=True)
VIDEO_EXTENSIONS = {".mp4", ".mkv", ".avi", ".wmv", ".mov", ".webm", ".flv", ".m4v"}

app = FastAPI(title="SovranoFlix API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Duration Cache ──
_duration_cache = {}

def load_duration_cache():
    global _duration_cache
    if CACHE_FILE.exists():
        try:
            _duration_cache = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            _duration_cache = {}

def save_duration_cache():
    try:
        CACHE_FILE.write_text(json.dumps(_duration_cache), encoding="utf-8")
    except Exception:
        pass

load_duration_cache()


# ── Helpers ──
def hash_path(p: str) -> str:
    return hashlib.md5(p.encode()).hexdigest()


def get_video_duration(path: str, vid_id: str) -> float | None:
    """Get video duration using ffprobe, with cache."""
    if vid_id in _duration_cache:
        return _duration_cache[vid_id]
    try:
        result = subprocess.run(
            [
                "ffprobe", "-v", "quiet", "-show_entries",
                "format=duration", "-of", "json", path,
            ],
            capture_output=True, text=True, timeout=10,
        )
        data = json.loads(result.stdout)
        dur = float(data["format"]["duration"])
        _duration_cache[vid_id] = dur
        return dur
    except Exception:
        return None


def generate_thumbnail(video_path: str, thumb_path: str) -> bool:
    """Generate a thumbnail from a video using ffmpeg."""
    try:
        vid_id = hash_path(video_path)
        duration = get_video_duration(video_path, vid_id)
        seek = min(duration * 0.15, 60) if duration else 5
        subprocess.run(
            [
                "ffmpeg", "-y", "-ss", str(int(seek)),
                "-i", video_path,
                "-vframes", "1",
                "-vf", "scale=480:-1",
                "-q:v", "5",
                thumb_path,
            ],
            capture_output=True, timeout=30,
        )
        return os.path.exists(thumb_path)
    except Exception:
        return False


# ── Scan Engine ──
def scan_library():
    """Scan VIDEO_ROOT and return structured data."""
    categories = []

    if not VIDEO_ROOT.exists():
        return categories

    for entry in sorted(VIDEO_ROOT.iterdir()):
        if entry.is_dir():
            videos = []
            subcategories = []
            for item in sorted(entry.iterdir()):
                if item.is_file() and item.suffix.lower() in VIDEO_EXTENSIONS:
                    vid_id = hash_path(str(item))
                    stat = item.stat()
                    dur = _duration_cache.get(vid_id)
                    videos.append({
                        "id": vid_id,
                        "title": item.stem,
                        "filename": item.name,
                        "path": str(item),
                        "size": stat.st_size,
                        "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                        "duration": dur,
                    })
                elif item.is_dir():
                    sub_videos = []
                    for sf in sorted(item.iterdir()):
                        if sf.is_file() and sf.suffix.lower() in VIDEO_EXTENSIONS:
                            sv_id = hash_path(str(sf))
                            s_stat = sf.stat()
                            dur = _duration_cache.get(sv_id)
                            sub_videos.append({
                                "id": sv_id,
                                "title": sf.stem,
                                "filename": sf.name,
                                "path": str(sf),
                                "size": s_stat.st_size,
                                "modified": datetime.fromtimestamp(s_stat.st_mtime).isoformat(),
                                "duration": dur,
                            })
                    if sub_videos:
                        subcategories.append({
                            "name": item.name,
                            "slug": hash_path(str(item)),
                            "count": len(sub_videos),
                            "videos": sub_videos,
                        })

            if videos or subcategories:
                # Sort videos by modified date (newest first)
                videos.sort(key=lambda v: v["modified"], reverse=True)
                categories.append({
                    "name": entry.name,
                    "slug": hash_path(entry.name),
                    "count": len(videos),
                    "videos": videos,
                    "subcategories": subcategories,
                })

        elif entry.is_file() and entry.suffix.lower() in VIDEO_EXTENSIONS:
            vid_id = hash_path(str(entry))
            stat = entry.stat()
            dur = _duration_cache.get(vid_id)
            root_cat = next((c for c in categories if c["name"] == "_Uncategorized"), None)
            if not root_cat:
                root_cat = {"name": "_Uncategorized", "slug": "uncategorized", "count": 0, "videos": [], "subcategories": []}
                categories.append(root_cat)
            root_cat["videos"].append({
                "id": vid_id,
                "title": entry.stem,
                "filename": entry.name,
                "path": str(entry),
                "size": stat.st_size,
                "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                "duration": dur,
            })
            root_cat["count"] += 1

    return categories


# ── API Routes ──
@app.get("/api/library")
def get_library():
    categories = scan_library()
    total_videos = sum(c["count"] for c in categories)
    return {
        "totalCategories": len(categories),
        "totalVideos": total_videos,
        "categories": categories,
    }


@app.get("/api/featured")
def get_featured():
    categories = scan_library()
    all_videos = []
    for cat in categories:
        for v in cat["videos"]:
            all_videos.append({**v, "category": cat["name"]})
    if not all_videos:
        raise HTTPException(404, "No videos found")
    featured = random.sample(all_videos, min(5, len(all_videos)))
    return featured


@app.get("/api/random-categories")
def get_random_categories(count: int = 7):
    categories = scan_library()
    cats_with_vids = [c for c in categories if c["count"] > 0]
    selected = random.sample(cats_with_vids, min(count, len(cats_with_vids)))
    return [{"name": c["name"], "slug": c["slug"], "count": c["count"], "preview": c["videos"][0]["id"] if c["videos"] else None} for c in selected]


@app.get("/api/random-videos")
def get_random_videos(count: int = 4):
    categories = scan_library()
    all_videos = []
    for cat in categories:
        for v in cat["videos"]:
            all_videos.append({**v, "category": cat["name"]})
    if not all_videos:
        raise HTTPException(404, "No videos found")
    return random.sample(all_videos, min(count, len(all_videos)))


@app.get("/api/tv-random")
def get_tv_random():
    """Get a single random video with duration probed for SovranoTV."""
    categories = scan_library()
    all_videos = []
    for cat in categories:
        for v in cat["videos"]:
            all_videos.append({**v, "category": cat["name"]})
    if not all_videos:
        raise HTTPException(404, "No videos found")
    
    # Try up to 10 times to find a video with duration > 120s
    for _ in range(10):
        video = random.choice(all_videos)
        dur = get_video_duration(video["path"], video["id"])
        if dur and dur > 120:
            save_duration_cache()
            video["duration"] = dur
            return video
    
    # Fallback: return any video with probed duration
    video = random.choice(all_videos)
    dur = get_video_duration(video["path"], video["id"])
    if dur:
        save_duration_cache()
    video["duration"] = dur
    return video


@app.get("/api/category/{slug}")
def get_category(slug: str):
    categories = scan_library()
    cat = next((c for c in categories if c["slug"] == slug), None)
    if not cat:
        raise HTTPException(404, "Category not found")
    return cat


@app.get("/api/thumb/{video_id}")
def get_thumbnail(video_id: str):
    thumb_path = THUMB_DIR / f"{video_id}.jpg"
    if thumb_path.exists():
        return FileResponse(str(thumb_path), media_type="image/jpeg")

    categories = scan_library()
    video_path = None
    for cat in categories:
        for v in cat["videos"]:
            if v["id"] == video_id:
                video_path = v["path"]
                break
        if not video_path:
            for sub in cat.get("subcategories", []):
                for v in sub["videos"]:
                    if v["id"] == video_id:
                        video_path = v["path"]
                        break
                if video_path:
                    break
        if video_path:
            break

    if not video_path or not os.path.exists(video_path):
        raise HTTPException(404, "Video not found")

    if generate_thumbnail(video_path, str(thumb_path)):
        save_duration_cache()
        return FileResponse(str(thumb_path), media_type="image/jpeg")
    else:
        raise HTTPException(500, "Failed to generate thumbnail")


@app.get("/api/stream/{video_id}")
async def stream_video(video_id: str, request: Request):
    categories = scan_library()
    video_path = None
    for cat in categories:
        for v in cat["videos"]:
            if v["id"] == video_id:
                video_path = v["path"]
                break
        if not video_path:
            for sub in cat.get("subcategories", []):
                for v in sub["videos"]:
                    if v["id"] == video_id:
                        video_path = v["path"]
                        break
                if video_path:
                    break
        if video_path:
            break

    if not video_path or not os.path.exists(video_path):
        raise HTTPException(404, "Video not found")

    file_size = os.path.getsize(video_path)
    ext = Path(video_path).suffix.lower()
    media_map = {
        ".mp4": "video/mp4", ".mkv": "video/x-matroska",
        ".avi": "video/x-msvideo", ".webm": "video/webm",
        ".mov": "video/quicktime", ".wmv": "video/x-ms-wmv",
        ".flv": "video/x-flv", ".m4v": "video/mp4",
    }
    content_type = media_map.get(ext, "video/mp4")

    range_header = request.headers.get("range")

    if range_header:
        # Parse range: "bytes=START-END"
        range_str = range_header.replace("bytes=", "")
        parts = range_str.split("-")
        start = int(parts[0]) if parts[0] else 0
        end = int(parts[1]) if parts[1] else min(start + 4 * 1024 * 1024, file_size - 1)
        end = min(end, file_size - 1)
        chunk_size = end - start + 1

        def iter_file():
            with open(video_path, "rb") as f:
                f.seek(start)
                remaining = chunk_size
                while remaining > 0:
                    read_size = min(65536, remaining)
                    data = f.read(read_size)
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        return StreamingResponse(
            iter_file(),
            status_code=206,
            media_type=content_type,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(chunk_size),
            },
        )
    else:
        return FileResponse(
            video_path,
            media_type=content_type,
            filename=Path(video_path).name,
            headers={"Accept-Ranges": "bytes"},
        )



@app.post("/api/open-explorer/{video_id}")
def open_in_explorer(video_id: str):
    categories = scan_library()
    video_path = None
    for cat in categories:
        for v in cat["videos"]:
            if v["id"] == video_id:
                video_path = v["path"]
                break
        if not video_path:
            for sub in cat.get("subcategories", []):
                for v in sub["videos"]:
                    if v["id"] == video_id:
                        video_path = v["path"]
                        break
                if video_path:
                    break
        if video_path:
            break

    if not video_path or not os.path.exists(video_path):
        raise HTTPException(404, "Video not found")

    subprocess.Popen(f'explorer /select,"{video_path}"', shell=True)
    return {"status": "ok"}


@app.get("/api/search")
def search_videos(q: str = ""):
    if not q or len(q) < 2:
        return {"results": []}
    q_lower = q.lower()
    categories = scan_library()
    results = []
    for cat in categories:
        if q_lower in cat["name"].lower():
            for v in cat["videos"][:5]:
                results.append({**v, "category": cat["name"]})
        else:
            for v in cat["videos"]:
                if q_lower in v["title"].lower():
                    results.append({**v, "category": cat["name"]})
    return {"results": results[:30]}


@app.get("/api/duration/{video_id}")
def get_duration(video_id: str):
    """Fetch and cache duration for a specific video."""
    if video_id in _duration_cache:
        return {"duration": _duration_cache[video_id]}
    
    categories = scan_library()
    video_path = None
    for cat in categories:
        for v in cat["videos"]:
            if v["id"] == video_id:
                video_path = v["path"]
                break
        if video_path:
            break

    if not video_path:
        raise HTTPException(404, "Video not found")
    
    dur = get_video_duration(video_path, video_id)
    if dur:
        save_duration_cache()
    return {"duration": dur}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=9800)
