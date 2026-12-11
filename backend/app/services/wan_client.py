from pathlib import Path
from typing import Any

from gradio_client import Client, handle_file


def classify_hf_exception(exc: Exception) -> tuple[str, str]:
    """Map Hugging Face ZeroGPU errors to clear codes without silent paid fallback."""
    msg = str(exc)
    lower = msg.lower()
    if any(k in lower for k in ("quota", "zerogpu", "exceeded", "429", "rate limit")):
        return (
            "QUOTA_EXHAUSTED",
            "Free Hugging Face ZeroGPU quota is exhausted or rate-limited. Try again later (no paid API fallback is used).",
        )
    if any(k in lower for k in ("timeout", "503", "504", "sleeping")):
        return (
            "GPU_UNAVAILABLE",
            "Hugging Face ZeroGPU Space is currently busy, sleeping, or timed out.",
        )
    return ("INFERENCE_ERROR", msg or "Inference failed on Hugging Face ZeroGPU.")


def _extract_video_path(result: Any) -> str:
    if isinstance(result, str):
        return result
    if isinstance(result, dict):
        if isinstance(result.get("video"), dict) and result["video"].get("path"):
            return str(result["video"]["path"])
        if result.get("path"):
            return str(result["path"])
        if result.get("url"):
            return str(result["url"])
    if isinstance(result, (list, tuple)) and result:
        return _extract_video_path(result[0])
    raise RuntimeError("No output MP4 path returned by Gradio Space.")


def run_remote_t2v(
    space_id: str,
    api_name: str,
    prompt: str,
    width: int,
    height: int,
    duration_seconds: int,
    hf_token: str | None = None,
) -> str:
    """Invoke remote Hugging Face ZeroGPU Space for Wan 2.1 T2V-1.3B."""
    client = Client(space_id, hf_token=hf_token)
    result = client.predict(
        prompt,
        width,
        height,
        duration_seconds,
        api_name=api_name,
    )
    return _extract_video_path(result)


def run_remote_i2v(
    space_id: str,
    api_name: str,
    image_path: Path,
    prompt: str,
    duration_seconds: int,
    hf_token: str | None = None,
) -> str:
    """Invoke remote Hugging Face ZeroGPU Space for Wan 2.1 I2V-14B-480P."""
    client = Client(space_id, hf_token=hf_token)
    result = client.predict(
        handle_file(str(image_path)),
        prompt,
        duration_seconds,
        api_name=api_name,
    )
    return _extract_video_path(result)
