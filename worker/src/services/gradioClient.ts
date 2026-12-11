export interface GradioFileData {
  path: string;
  url?: string;
  orig_name?: string;
  mime_type?: string;
  meta: { _type: 'gradio.FileData' };
}

export type GradioPollResult =
  | { state: 'processing' }
  | { state: 'completed'; videoUrl: string }
  | { state: 'failed'; code: string; message: string };

export function resolveSpaceBaseUrl(spaceIdOrUrl: string): string {
  const trimmed = spaceIdOrUrl.trim().replace(/\/+$/, '');
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  const slug = trimmed
    .toLowerCase()
    .replace(/\//g, '-')
    .replace(/[_.]/g, '-');
  return `https://${slug}.hf.space`;
}

export function classifyHfError(rawMessage: string, httpStatus?: number): { code: string; message: string } {
  const lower = rawMessage.toLowerCase();
  if (
    httpStatus === 429 ||
    lower.includes('quota') ||
    lower.includes('zerogpu') ||
    lower.includes('exceeded') ||
    lower.includes('gpu task aborted') ||
    lower.includes('rate limit')
  ) {
    return {
      code: 'QUOTA_EXHAUSTED',
      message:
        'Free Hugging Face ZeroGPU quota is currently exhausted or rate-limited. Wait for quota reset or try again later (no paid API fallback is used).',
    };
  }
  if (httpStatus === 503 || httpStatus === 504 || lower.includes('timeout') || lower.includes('sleeping')) {
    return {
      code: 'GPU_UNAVAILABLE',
      message: 'Hugging Face ZeroGPU Space is currently busy, sleeping, or timed out. Please retry shortly.',
    };
  }
  if (httpStatus === 401 || httpStatus === 403) {
    return {
      code: 'HF_AUTH_ERROR',
      message: 'Hugging Face Space rejected the request token. Verify HF_TOKEN in Worker secrets.',
    };
  }
  return {
    code: 'INFERENCE_ERROR',
    message: rawMessage || 'Video generation failed on Hugging Face ZeroGPU.',
  };
}

function buildAuthHeaders(hfToken?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (hfToken && hfToken.trim().length > 0) {
    headers['Authorization'] = `Bearer ${hfToken.trim()}`;
  }
  return headers;
}

export async function uploadImageToGradio(
  spaceId: string,
  bytes: Uint8Array,
  filename: string,
  mimeType: string,
  hfToken?: string
): Promise<GradioFileData> {
  const baseUrl = resolveSpaceBaseUrl(spaceId);
  const form = new FormData();
  const blob = new Blob([bytes], { type: mimeType });
  form.append('files', blob, filename);

  const res = await fetch(`${baseUrl}/gradio_api/upload`, {
    method: 'POST',
    headers: buildAuthHeaders(hfToken),
    body: form,
  });

  if (!res.ok) {
    const text = await res.text();
    const classified = classifyHfError(text, res.status);
    throw new Error(`${classified.code}: ${classified.message}`);
  }

  const uploadedPaths = (await res.json()) as string[];
  const path = uploadedPaths[0];
  if (!path) {
    throw new Error('INFERENCE_ERROR: Gradio upload did not return a file path.');
  }

  return {
    path,
    url: `${baseUrl}/gradio_api/file=${path}`,
    orig_name: filename,
    mime_type: mimeType,
    meta: { _type: 'gradio.FileData' },
  };
}

export async function submitGradioJob(
  spaceId: string,
  apiName: string,
  data: unknown[],
  hfToken?: string
): Promise<{ ok: true; eventId: string } | { ok: false; code: string; message: string }> {
  const baseUrl = resolveSpaceBaseUrl(spaceId);
  const cleanApi = apiName.replace(/^\/+/, '');

  const res = await fetch(`${baseUrl}/gradio_api/call/${cleanApi}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(hfToken),
    },
    body: JSON.stringify({ data }),
  });

  if (!res.ok) {
    const text = await res.text();
    const classified = classifyHfError(text, res.status);
    return { ok: false, ...classified };
  }

  const payload = (await res.json()) as { event_id?: string };
  if (!payload.event_id) {
    return {
      ok: false,
      code: 'INFERENCE_ERROR',
      message: 'Gradio Space did not return an event_id.',
    };
  }

  return { ok: true, eventId: payload.event_id };
}

export function parseGradioSseText(sseText: string, baseUrl: string): GradioPollResult {
  const blocks = sseText.split(/\r?\n\r?\n/);
  let latestState: GradioPollResult = { state: 'processing' };

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = '';
    const dataLines: string[] = [];

    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    const rawData = dataLines.join('\n');
    if (eventName === 'error') {
      const classified = classifyHfError(rawData);
      return { state: 'failed', ...classified };
    }

    if (eventName === 'complete') {
      try {
        const parsed = JSON.parse(rawData) as unknown[];
        const videoUrl = extractVideoUrlFromGradioOutput(parsed, baseUrl);
        if (videoUrl) {
          return { state: 'completed', videoUrl };
        }
        return {
          state: 'failed',
          code: 'INFERENCE_ERROR',
          message: 'Generation completed, but no output MP4 URL was returned by the Space.',
        };
      } catch {
        return {
          state: 'failed',
          code: 'INFERENCE_ERROR',
          message: 'Failed to parse completed output from Gradio Space.',
        };
      }
    }

    if (eventName === 'generating' || eventName === 'heartbeat') {
      latestState = { state: 'processing' };
    }
  }

  return latestState;
}

export function extractVideoUrlFromGradioOutput(output: unknown[], baseUrl: string): string | null {
  for (const item of output) {
    if (typeof item === 'string' && (item.endsWith('.mp4') || item.startsWith('http'))) {
      return item;
    }
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.url === 'string' && obj.url.length > 0) {
        return obj.url;
      }
      if (typeof obj.path === 'string' && obj.path.length > 0) {
        return `${baseUrl}/gradio_api/file=${obj.path}`;
      }
      if (obj.video && typeof obj.video === 'object') {
        const nested = extractVideoUrlFromGradioOutput([obj.video], baseUrl);
        if (nested) return nested;
      }
    }
  }
  return null;
}

export async function pollGradioJob(
  spaceId: string,
  apiName: string,
  eventId: string,
  hfToken?: string,
  pollWindowMs = 10000
): Promise<GradioPollResult> {
  const baseUrl = resolveSpaceBaseUrl(spaceId);
  const cleanApi = apiName.replace(/^\/+/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), pollWindowMs);

  let accumulated = '';
  try {
    const res = await fetch(`${baseUrl}/gradio_api/call/${cleanApi}/${eventId}`, {
      method: 'GET',
      headers: buildAuthHeaders(hfToken),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      const classified = classifyHfError(text, res.status);
      return { state: 'failed', ...classified };
    }

    if (!res.body) {
      return { state: 'processing' };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      accumulated += decoder.decode(value, { stream: true });
      const parsed = parseGradioSseText(accumulated, baseUrl);
      if (parsed.state !== 'processing') {
        controller.abort();
        return parsed;
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      const parsed = parseGradioSseText(accumulated, baseUrl);
      return parsed;
    }
    return {
      state: 'failed',
      code: 'GPU_UNAVAILABLE',
      message: err instanceof Error ? err.message : 'Failed to poll Hugging Face Space.',
    };
  } finally {
    clearTimeout(timer);
  }

  return parseGradioSseText(accumulated, baseUrl);
}
