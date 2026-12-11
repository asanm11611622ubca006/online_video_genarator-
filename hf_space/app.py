"""
Hugging Face Gradio ZeroGPU Space for Wan 2.1:
- Text-to-Video: Wan-AI/Wan2.1-T2V-1.3B-Diffusers
- Image-to-Video: Wan-AI/Wan2.1-I2V-14B-480P-Diffusers

Note: Creating/hosting a ZeroGPU Space requires Hugging Face PRO.
Free HF accounts should point the Cloudflare Worker to existing public ZeroGPU Spaces.
"""

import tempfile
import gradio as gr
import spaces
import torch
from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline
from diffusers.utils import export_to_video
from PIL import Image

T2V_MODEL_ID = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
I2V_MODEL_ID = "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers"

_t2v_pipe = None
_i2v_pipe = None


def _get_t2v_pipe() -> WanPipeline:
    global _t2v_pipe
    if _t2v_pipe is None:
        vae = AutoencoderKLWan.from_pretrained(T2V_MODEL_ID, subfolder="vae", torch_dtype=torch.float32)
        _t2v_pipe = WanPipeline.from_pretrained(T2V_MODEL_ID, vae=vae, torch_dtype=torch.bfloat16)
        _t2v_pipe.enable_model_cpu_offload()
    return _t2v_pipe


def _get_i2v_pipe() -> WanImageToVideoPipeline:
    global _i2v_pipe
    if _i2v_pipe is None:
        vae = AutoencoderKLWan.from_pretrained(I2V_MODEL_ID, subfolder="vae", torch_dtype=torch.float32)
        _i2v_pipe = WanImageToVideoPipeline.from_pretrained(I2V_MODEL_ID, vae=vae, torch_dtype=torch.bfloat16)
        _i2v_pipe.enable_model_cpu_offload()
    return _i2v_pipe


@spaces.GPU(duration=90)
def t2v_generation(prompt: str, width: int = 832, height: int = 480, duration_seconds: int = 5) -> str:
    pipe = _get_t2v_pipe()
    num_frames = max(17, min(81, int(duration_seconds) * 16 + 1))
    output = pipe(
        prompt=prompt,
        height=int(height),
        width=int(width),
        num_frames=num_frames,
        num_inference_steps=25,
        guidance_scale=5.0,
    ).frames[0]
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        export_to_video(output, tmp.name, fps=16)
        return tmp.name


@spaces.GPU(duration=120)
def generate_video(image: Image.Image, prompt: str, duration_seconds: int = 5) -> str:
    pipe = _get_i2v_pipe()
    num_frames = max(17, min(81, int(duration_seconds) * 16 + 1))
    resized = image.convert("RGB").resize((832, 480))
    output = pipe(
        image=resized,
        prompt=prompt,
        height=480,
        width=832,
        num_frames=num_frames,
        num_inference_steps=20,
        guidance_scale=5.0,
    ).frames[0]
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        export_to_video(output, tmp.name, fps=16)
        return tmp.name


with gr.Blocks(title="Wan 2.1 Video Generator") as demo:
    gr.Markdown("# Wan 2.1 ZeroGPU Inference (T2V-1.3B & I2V-14B-480P)")
    with gr.Tab("Text-to-Video (1.3B)"):
        t2v_prompt = gr.Textbox(label="Prompt")
        t2v_w = gr.Number(value=832, label="Width")
        t2v_h = gr.Number(value=480, label="Height")
        t2v_dur = gr.Slider(3, 5, value=5, step=1, label="Duration (s)")
        t2v_out = gr.Video(label="Output")
        gr.Button("Generate").click(
            t2v_generation,
            inputs=[t2v_prompt, t2v_w, t2v_h, t2v_dur],
            outputs=t2v_out,
            api_name="t2v_generation",
        )

    with gr.Tab("Image-to-Video (14B-480P)"):
        i2v_img = gr.Image(type="pil", label="Source Image")
        i2v_prompt = gr.Textbox(label="Animation Prompt")
        i2v_dur = gr.Slider(3, 5, value=5, step=1, label="Duration (s)")
        i2v_out = gr.Video(label="Output")
        gr.Button("Generate").click(
            generate_video,
            inputs=[i2v_img, i2v_prompt, i2v_dur],
            outputs=i2v_out,
            api_name="generate_video",
        )

if __name__ == "__main__":
    demo.launch()
