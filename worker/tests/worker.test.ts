import { describe, expect, it } from 'vitest';
import { generateOtpCode, hashPassword, signToken, verifyPassword, verifyToken } from '../src/services/auth';
import {
  classifyHfError,
  extractVideoUrlFromGradioOutput,
  parseGradioSseText,
  resolveSpaceBaseUrl,
} from '../src/services/gradioClient';
import {
  validateAdvancedSettings,
  validateImageBuffer,
  validatePrompt,
  validateVideoSettings,
} from '../src/utils/validation';

describe('Validation helpers', () => {
  it('validates prompts correctly', () => {
    expect(validatePrompt('hi').ok).toBe(false);
    expect(validatePrompt('A cinematic drone shot of misty mountains at sunrise').ok).toBe(true);
  });

  it('validates video settings correctly', () => {
    const valid = validateVideoSettings({ aspect_ratio: '16:9', resolution: '480p', duration_seconds: 5 });
    expect(valid.ok).toBe(true);
    const badAspect = validateVideoSettings({ aspect_ratio: '4:3' });
    expect(badAspect.ok).toBe(false);
  });

  it('rejects spoofed image files using magic bytes', () => {
    const fakeBytes = new TextEncoder().encode('not-an-image');
    const res = validateImageBuffer(fakeBytes, 'image/png', 10 * 1024 * 1024);
    expect(res.ok).toBe(false);
  });

  it('accepts valid PNG and JPEG magic bytes', () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    expect(validateImageBuffer(pngHeader, 'image/png', 1024).ok).toBe(true);
    expect(validateImageBuffer(jpgHeader, 'image/jpeg', 1024).ok).toBe(true);
  });

  it('validates advanced generation settings', () => {
    expect(validateAdvancedSettings({ guidance_scale: 1.5, steps: 6, negative_prompt: 'blurry' }).ok).toBe(true);
    expect(validateAdvancedSettings({ guidance_scale: 99 }).ok).toBe(false);
    expect(validateAdvancedSettings({ steps: 100 }).ok).toBe(false);
  });
});

describe('Gradio ZeroGPU client helpers', () => {
  it('resolves Hugging Face Space IDs to hf.space URLs', () => {
    expect(resolveSpaceBaseUrl('Wan-AI/Wan2.1')).toBe('https://wan-ai-wan2-1.hf.space');
    expect(resolveSpaceBaseUrl('multimodalart/wan2-1-fast')).toBe('https://multimodalart-wan2-1-fast.hf.space');
  });

  it('detects ZeroGPU quota exhaustion without silent paid fallback', () => {
    const err = classifyHfError('You have exceeded your ZeroGPU quota for today', 429);
    expect(err.code).toBe('QUOTA_EXHAUSTED');
    expect(err.message).toContain('no paid API fallback');
  });

  it('parses completed Gradio SSE blocks and extracts MP4 URL', () => {
    const sse = `event: generating\ndata: null\n\nevent: complete\ndata: [{"video":{"url":"https://example.hf.space/file=/tmp/out.mp4"}}]\n\n`;
    const parsed = parseGradioSseText(sse, 'https://example.hf.space');
    expect(parsed).toEqual({
      state: 'completed',
      videoUrl: 'https://example.hf.space/file=/tmp/out.mp4',
    });
  });

  it('parses Gradio SSE error blocks for ZeroGPU quota errors', () => {
    const sse = `event: error\ndata: ZeroGPU quota exceeded\n\n`;
    const parsed = parseGradioSseText(sse, 'https://example.hf.space');
    expect(parsed.state).toBe('failed');
    if (parsed.state === 'failed') {
      expect(parsed.code).toBe('QUOTA_EXHAUSTED');
    }
  });

  it('extracts relative file path when url is absent', () => {
    const url = extractVideoUrlFromGradioOutput([{ path: '/tmp/video.mp4' }], 'https://demo.hf.space');
    expect(url).toBe('https://demo.hf.space/gradio_api/file=/tmp/video.mp4');
  });
});

describe('Auth & OTP helpers', () => {
  it('hashes and verifies passwords with PBKDF2', async () => {
    const hash = await hashPassword('secret123');
    expect(await verifyPassword('secret123', hash)).toBe(true);
    expect(await verifyPassword('wrongpass', hash)).toBe(false);
  });

  it('signs and verifies HMAC session tokens', async () => {
    const user = { id: 'u1', name: 'Chandru', email: 'chandru@example.com' };
    const token = await signToken(user, 'test-secret');
    expect(await verifyToken(token, 'test-secret')).toEqual(user);
    expect(await verifyToken(token, 'wrong-secret')).toBeNull();
  });

  it('generates 6-digit OTP codes', () => {
    const otp = generateOtpCode();
    expect(otp).toMatch(/^\d{6}$/);
  });
});
