import type { AspectRatio, Resolution } from '../types';

export const ALLOWED_ASPECT_RATIOS: readonly AspectRatio[] = ['16:9', '9:16', '1:1'];
export const ALLOWED_RESOLUTIONS: readonly Resolution[] = ['480p'];
export const MIN_DURATION_SECONDS = 3;
export const MAX_DURATION_SECONDS = 5;

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

export function corsHeaders(origin = '*'): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export function jsonResponse(
  data: unknown,
  status = 200,
  origin = '*'
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(origin),
    },
  });
}

export function errorResponse(
  code: string,
  message: string,
  status = 400,
  origin = '*'
): Response {
  return jsonResponse({ error: { code, message } }, status, origin);
}

export function validatePrompt(prompt: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof prompt !== 'string') {
    return { ok: false, message: 'Prompt must be a string.' };
  }
  const trimmed = prompt.trim();
  if (trimmed.length < 3) {
    return { ok: false, message: 'Prompt must be at least 3 characters long.' };
  }
  if (trimmed.length > 1000) {
    return { ok: false, message: 'Prompt must be 1000 characters or fewer.' };
  }
  return { ok: true, value: trimmed };
}

export function validateVideoSettings(input: {
  aspect_ratio?: unknown;
  resolution?: unknown;
  duration_seconds?: unknown;
}):
  | { ok: true; aspect_ratio: AspectRatio; resolution: Resolution; duration_seconds: number }
  | { ok: false; message: string } {
  const aspect = (input.aspect_ratio ?? '16:9') as AspectRatio;
  if (!ALLOWED_ASPECT_RATIOS.includes(aspect)) {
    return { ok: false, message: `Invalid aspect_ratio. Allowed: ${ALLOWED_ASPECT_RATIOS.join(', ')}` };
  }

  const resolution = (input.resolution ?? '480p') as Resolution;
  if (!ALLOWED_RESOLUTIONS.includes(resolution)) {
    return { ok: false, message: `Invalid resolution. Allowed: ${ALLOWED_RESOLUTIONS.join(', ')}` };
  }

  const duration = Number(input.duration_seconds ?? 5);
  if (!Number.isInteger(duration) || duration < MIN_DURATION_SECONDS || duration > MAX_DURATION_SECONDS) {
    return {
      ok: false,
      message: `Invalid duration_seconds. Must be an integer between ${MIN_DURATION_SECONDS} and ${MAX_DURATION_SECONDS}.`,
    };
  }

  return { ok: true, aspect_ratio: aspect, resolution, duration_seconds: duration };
}

export function validateImageBuffer(
  bytes: Uint8Array,
  mimeType: string,
  maxBytes: number
): { ok: true; ext: 'jpg' | 'png'; normalizedMime: 'image/jpeg' | 'image/png' } | { ok: false; message: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase())) {
    return { ok: false, message: 'Only JPG, JPEG, and PNG images are supported.' };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, message: 'Uploaded image is empty.' };
  }
  if (bytes.byteLength > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, message: `Image exceeds maximum allowed size of ${maxMb} MB.` };
  }

  // Verify magic bytes so renamed/spoofed files are rejected.
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  if (isJpeg) {
    return { ok: true, ext: 'jpg', normalizedMime: 'image/jpeg' };
  }
  if (isPng) {
    return { ok: true, ext: 'png', normalizedMime: 'image/png' };
  }
  return { ok: false, message: 'File contents do not match a valid JPEG or PNG image.' };
}

export function validateAdvancedSettings(input: {
  negative_prompt?: unknown;
  guidance_scale?: unknown;
  steps?: unknown;
}):
  | { ok: true; negative_prompt?: string; guidance_scale?: number; steps?: number }
  | { ok: false; message: string } {
  let negative_prompt: string | undefined;
  if (input.negative_prompt !== undefined && input.negative_prompt !== null && input.negative_prompt !== '') {
    if (typeof input.negative_prompt !== 'string' || input.negative_prompt.trim().length > 500) {
      return { ok: false, message: 'negative_prompt must be a string of 500 characters or fewer.' };
    }
    negative_prompt = input.negative_prompt.trim();
  }

  let guidance_scale: number | undefined;
  if (input.guidance_scale !== undefined && input.guidance_scale !== null && input.guidance_scale !== '') {
    const val = Number(input.guidance_scale);
    if (!Number.isFinite(val) || val < 0.5 || val > 15) {
      return { ok: false, message: 'guidance_scale must be between 0.5 and 15.' };
    }
    guidance_scale = val;
  }

  let steps: number | undefined;
  if (input.steps !== undefined && input.steps !== null && input.steps !== '') {
    const val = Number(input.steps);
    if (!Number.isInteger(val) || val < 2 || val > 30) {
      return { ok: false, message: 'steps must be an integer between 2 and 30.' };
    }
    steps = val;
  }

  return { ok: true, negative_prompt, guidance_scale, steps };
}

export function dimensionsForAspect(aspect: AspectRatio): { width: number; height: number } {
  switch (aspect) {
    case '9:16':
      return { width: 480, height: 832 };
    case '1:1':
      return { width: 640, height: 640 };
    case '16:9':
    default:
      return { width: 832, height: 480 };
  }
}
