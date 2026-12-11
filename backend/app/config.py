import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    hf_token: str | None = os.getenv("HF_TOKEN") or None
    hf_t2v_space_id: str = os.getenv("HF_T2V_SPACE_ID", "Wan-AI/Wan2.1")
    hf_t2v_api_name: str = os.getenv("HF_T2V_API_NAME", "/t2v_generation")
    hf_i2v_space_id: str = os.getenv("HF_I2V_SPACE_ID", "multimodalart/wan2-1-fast")
    hf_i2v_api_name: str = os.getenv("HF_I2V_API_NAME", "/generate_video")
    max_image_upload_mb: int = int(os.getenv("MAX_IMAGE_UPLOAD_MB", "10"))
    data_dir: Path = Path(os.getenv("DATA_DIR", "./data"))


settings = Settings()
