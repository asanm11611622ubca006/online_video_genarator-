from typing import Literal, Optional
from pydantic import BaseModel, Field

GenerationType = Literal["t2v", "i2v"]
JobStatus = Literal["queued", "processing", "completed", "failed"]
AspectRatio = Literal["16:9", "9:16", "1:1"]
Resolution = Literal["480p"]


class T2VRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=1000)
    aspect_ratio: AspectRatio = "16:9"
    resolution: Resolution = "480p"
    duration_seconds: int = Field(default=5, ge=3, le=5)


class VideoJobDTO(BaseModel):
    id: str
    prompt: str
    generation_type: GenerationType
    model_name: str
    space_id: str
    aspect_ratio: AspectRatio
    resolution: Resolution
    duration_seconds: int
    status: JobStatus
    hf_event_id: Optional[str] = None
    input_image_key: Optional[str] = None
    output_video_key: Optional[str] = None
    output_video_url: Optional[str] = None
    input_image_url: Optional[str] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    created_at: str
    updated_at: str


class DashboardStatsDTO(BaseModel):
    total: int
    completed: int
    processing: int
    failed: int


class JobsListResponse(BaseModel):
    jobs: list[VideoJobDTO]
    stats: DashboardStatsDTO
