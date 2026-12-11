from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import JOBS, app

client = TestClient(app)


def test_health() -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["models"]["t2v"] == "Wan2.1-T2V-1.3B"
    assert body["models"]["i2v"] == "Wan2.1-I2V-14B-480P"


def test_t2v_rejects_short_prompt() -> None:
    res = client.post("/api/generate/t2v", json={"prompt": "hi"})
    assert res.status_code == 422


def test_t2v_handles_zerogpu_quota_error(tmp_path: Path) -> None:
    JOBS.clear()
    with patch("app.main.run_remote_t2v", side_effect=RuntimeError("ZeroGPU quota exceeded")):
        res = client.post(
            "/api/generate/t2v",
            json={"prompt": "A serene waterfall in a misty bamboo forest", "aspect_ratio": "16:9"},
        )
        assert res.status_code == 202
        job_id = res.json()["job"]["id"]
        status_res = client.get(f"/api/jobs/{job_id}")
        assert status_res.status_code == 200
        job = status_res.json()["job"]
        assert job["status"] == "failed"
        assert job["error_code"] == "QUOTA_EXHAUSTED"


def test_i2v_rejects_spoofed_png() -> None:
    res = client.post(
        "/api/generate/i2v",
        files={"image": ("fake.png", b"not-real-png-bytes", "image/png")},
        data={"prompt": "Slow camera zoom in", "aspect_ratio": "16:9", "duration_seconds": "5"},
    )
    assert res.status_code == 400
    assert "JPEG or PNG" in res.json()["detail"]


def test_delete_job_and_system_status() -> None:
    JOBS.clear()
    with patch("app.main.run_remote_t2v", side_effect=RuntimeError("ZeroGPU quota exceeded")):
        create_res = client.post("/api/generate/t2v", json={"prompt": "A calm river in morning fog"})
        job_id = create_res.json()["job"]["id"]
    sys_res = client.get("/api/system")
    assert sys_res.status_code == 200
    assert sys_res.json()["backend_connected"] is True
    del_res = client.delete(f"/api/jobs/{job_id}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
