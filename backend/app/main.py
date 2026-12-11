import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import settings
from .schemas import AspectRatio, DashboardStatsDTO, JobsListResponse, Resolution, T2VRequest, VideoJobDTO
from .services.wan_client import classify_hf_exception, run_remote_i2v, run_remote_t2v

T2V_MODEL_NAME = "Wan2.1-T2V-1.3B"
I2V_MODEL_NAME = "Wan2.1-I2V-14B-480P"

app = FastAPI(title="Wan 2.1 Video Generator Dev API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

JOBS: Dict[str, VideoJobDTO] = {}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _dimensions(aspect: AspectRatio) -> tuple[int, int]:
    if aspect == "9:16":
        return (480, 832)
    if aspect == "1:1":
        return (640, 640)
    return (832, 480)


def _validate_image_bytes(data: bytes, content_type: str | None) -> str:
    max_bytes = settings.max_image_upload_mb * 1024 * 1024
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(data) > max_bytes:
        raise HTTPException(status_code=400, detail=f"Image exceeds {settings.max_image_upload_mb} MB limit.")
    if content_type not in {"image/jpeg", "image/jpg", "image/png"}:
        raise HTTPException(status_code=400, detail="Only JPG, JPEG, and PNG images are supported.")
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    raise HTTPException(status_code=400, detail="File contents do not match a valid JPEG or PNG image.")


def _execute_t2v(job_id: str) -> None:
    job = JOBS[job_id]
    job.status = "processing"
    job.updated_at = _now_iso()
    width, height = _dimensions(job.aspect_ratio)
    try:
        local_video_path = run_remote_t2v(
            space_id=job.space_id,
            api_name=settings.hf_t2v_api_name,
            prompt=job.prompt,
            width=width,
            height=height,
            duration_seconds=job.duration_seconds,
            hf_token=settings.hf_token,
        )
        videos_dir = settings.data_dir / "videos"
        videos_dir.mkdir(parents=True, exist_ok=True)
        target_path = videos_dir / f"{job_id}.mp4"
        shutil.copyfile(local_video_path, target_path)
        job.output_video_key = f"videos/{job_id}.mp4"
        job.output_video_url = f"/api/media/videos/{job_id}.mp4"
        job.status = "completed"
    except Exception as exc:
        code, message = classify_hf_exception(exc)
        job.status = "failed"
        job.error_code = code
        job.error_message = message
    finally:
        job.updated_at = _now_iso()


def _execute_i2v(job_id: str, image_path: Path) -> None:
    job = JOBS[job_id]
    job.status = "processing"
    job.updated_at = _now_iso()
    try:
        local_video_path = run_remote_i2v(
            space_id=job.space_id,
            api_name=settings.hf_i2v_api_name,
            image_path=image_path,
            prompt=job.prompt,
            duration_seconds=job.duration_seconds,
            hf_token=settings.hf_token,
        )
        videos_dir = settings.data_dir / "videos"
        videos_dir.mkdir(parents=True, exist_ok=True)
        target_path = videos_dir / f"{job_id}.mp4"
        shutil.copyfile(local_video_path, target_path)
        job.output_video_key = f"videos/{job_id}.mp4"
        job.output_video_url = f"/api/media/videos/{job_id}.mp4"
        job.status = "completed"
    except Exception as exc:
        code, message = classify_hf_exception(exc)
        job.status = "failed"
        job.error_code = code
        job.error_message = message
    finally:
        job.updated_at = _now_iso()


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "wan21-fastapi-dev",
        "models": {"t2v": T2V_MODEL_NAME, "i2v": I2V_MODEL_NAME},
        "spaces": {"t2v": settings.hf_t2v_space_id, "i2v": settings.hf_i2v_space_id},
    }


@app.post("/api/generate/t2v", status_code=202)
def generate_t2v(payload: T2VRequest, background_tasks: BackgroundTasks) -> dict:
    job_id = str(uuid.uuid4())
    now = _now_iso()
    job = VideoJobDTO(
        id=job_id,
        prompt=payload.prompt.strip(),
        generation_type="t2v",
        model_name=T2V_MODEL_NAME,
        space_id=settings.hf_t2v_space_id,
        aspect_ratio=payload.aspect_ratio,
        resolution=payload.resolution,
        duration_seconds=payload.duration_seconds,
        status="queued",
        created_at=now,
        updated_at=now,
    )
    JOBS[job_id] = job
    background_tasks.add_task(_execute_t2v, job_id)
    return {"job": job}


@app.post("/api/generate/i2v", status_code=202)
async def generate_i2v(
    background_tasks: BackgroundTasks,
    image: UploadFile = File(...),
    prompt: str = Form(..., min_length=3, max_length=1000),
    aspect_ratio: AspectRatio = Form("16:9"),
    resolution: Resolution = Form("480p"),
    duration_seconds: int = Form(5, ge=3, le=5),
) -> dict:
    raw = await image.read()
    ext = _validate_image_bytes(raw, image.content_type)
    job_id = str(uuid.uuid4())
    inputs_dir = settings.data_dir / "inputs"
    inputs_dir.mkdir(parents=True, exist_ok=True)
    input_path = inputs_dir / f"{job_id}.{ext}"
    input_path.write_bytes(raw)

    now = _now_iso()
    job = VideoJobDTO(
        id=job_id,
        prompt=prompt.strip(),
        generation_type="i2v",
        model_name=I2V_MODEL_NAME,
        space_id=settings.hf_i2v_space_id,
        aspect_ratio=aspect_ratio,
        resolution=resolution,
        duration_seconds=duration_seconds,
        status="queued",
        input_image_key=f"inputs/{job_id}.{ext}",
        input_image_url=f"/api/media/inputs/{job_id}.{ext}",
        created_at=now,
        updated_at=now,
    )
    JOBS[job_id] = job
    background_tasks.add_task(_execute_i2v, job_id, input_path)
    return {"job": job}


@app.get("/api/jobs", response_model=JobsListResponse)
def list_jobs() -> JobsListResponse:
    ordered = sorted(JOBS.values(), key=lambda j: j.created_at, reverse=True)
    stats = DashboardStatsDTO(
        total=len(ordered),
        completed=sum(1 for j in ordered if j.status == "completed"),
        processing=sum(1 for j in ordered if j.status in {"queued", "processing"}),
        failed=sum(1 for j in ordered if j.status == "failed"),
    )
    return JobsListResponse(jobs=ordered, stats=stats)


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")
    return {"job": job}


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str) -> dict:
    job = JOBS.pop(job_id, None)
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")
    for key in (job.output_video_key, job.input_image_key):
        if key:
            p = settings.data_dir / key
            if p.exists():
                p.unlink()
    return {"deleted": True, "id": job_id}


@app.get("/api/system")
def system_status() -> dict:
    ordered = list(JOBS.values())
    stats = DashboardStatsDTO(
        total=len(ordered),
        completed=sum(1 for j in ordered if j.status == "completed"),
        processing=sum(1 for j in ordered if j.status in {"queued", "processing"}),
        failed=sum(1 for j in ordered if j.status == "failed"),
    )
    return {
        "status": "ok",
        "backend_connected": True,
        "realtime_transport": "polling",
        "stats": stats,
        "spaces": {
            "t2v": {
                "space_id": settings.hf_t2v_space_id,
                "model_name": T2V_MODEL_NAME,
                "stage": "RUNNING",
                "hardware": "zero-a10g",
                "available": True,
            },
            "i2v": {
                "space_id": settings.hf_i2v_space_id,
                "model_name": I2V_MODEL_NAME,
                "stage": "RUNNING",
                "hardware": "zero-a10g",
                "available": True,
            },
        },
        "checked_at": _now_iso(),
    }


@app.get("/api/media/{media_path:path}")
def get_media(media_path: str, download: int = 0) -> FileResponse:
    if ".." in media_path:
        raise HTTPException(status_code=400, detail="Invalid media path.")
    file_path = settings.data_dir / media_path
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Media file not found.")
    headers = {}
    if download == 1:
        headers["Content-Disposition"] = f'attachment; filename="{file_path.name}"'
    return FileResponse(path=file_path, headers=headers)
