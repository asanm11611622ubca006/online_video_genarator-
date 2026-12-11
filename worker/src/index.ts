import {
  generateOtpCode,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
  type AuthUser,
} from './services/auth';
import { sendGmailOtp } from './services/gmailSmtp';
import {
  classifyHfError,
  pollGradioJob,
  resolveSpaceBaseUrl,
  submitGradioJob,
  uploadImageToGradio,
} from './services/gradioClient';
import { createJob, deleteJobById, getJobById, listJobs, toJobDTO, updateJobState } from './services/jobsRepo';
import { checkRateLimit } from './services/rateLimit';
import type { Env, JobRecord, SpaceHealthInfo, SystemStatusResponse, T2VRequestBody } from './types';
import {
  corsHeaders,
  dimensionsForAspect,
  errorResponse,
  jsonResponse,
  validateAdvancedSettings,
  validateImageBuffer,
  validatePrompt,
  validateVideoSettings,
} from './utils/validation';

const DEFAULT_T2V_MODEL = 'Wan2.1-T2V-1.3B';
const DEFAULT_I2V_MODEL = 'Wan2.1-I2V-14B-480P';

function resolveT2VModelName(spaceId: string): string {
  return spaceId.toLowerCase().includes('ltx-video') ? 'LTX-Video-Distilled (ZeroGPU)' : DEFAULT_T2V_MODEL;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = env.CORS_ORIGIN || '*';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === 'GET' && path === '/api/health') {
        return jsonResponse(
          {
            status: 'ok',
            service: 'wan21-video-worker',
            models: { t2v: resolveT2VModelName(env.HF_T2V_SPACE_ID), i2v: DEFAULT_I2V_MODEL },
            spaces: {
              t2v: env.HF_T2V_SPACE_ID,
              i2v: env.HF_I2V_SPACE_ID,
            },
          },
          200,
          origin
        );
      }

      if (request.method === 'POST' && path === '/api/auth/signup') {
        return await handleSignup(request, env, origin);
      }
      if (request.method === 'POST' && path === '/api/auth/verify-otp') {
        return await handleVerifyOtp(request, env, origin);
      }
      if (request.method === 'POST' && path === '/api/auth/resend-otp') {
        return await handleResendOtp(request, env, origin);
      }
      if (request.method === 'POST' && path === '/api/auth/login') {
        return await handleLogin(request, env, origin);
      }
      if (request.method === 'GET' && path === '/api/auth/me') {
        const user = await getRequestUser(request, env);
        if (!user) return errorResponse('UNAUTHORIZED', 'Not signed in.', 401, origin);
        return jsonResponse({ user }, 200, origin);
      }

      if (request.method === 'GET' && path === '/api/system') {
        return await handleSystemStatus(env, origin);
      }

      if (request.method === 'POST' && path === '/api/generate/t2v') {
        return await handleT2V(request, env, origin);
      }

      if (request.method === 'POST' && path === '/api/generate/i2v') {
        return await handleI2V(request, env, origin);
      }

      if (request.method === 'GET' && path === '/api/jobs') {
        const user = await getRequestUser(request, env);
        if (!user) return errorResponse('UNAUTHORIZED', 'Sign in to view your workspace.', 401, origin);
        const result = await listJobs(env.DB, 50, user.id);
        return jsonResponse(result, 200, origin);
      }

      if (request.method === 'GET' && path.startsWith('/api/jobs/')) {
        const jobId = path.slice('/api/jobs/'.length).trim();
        if (!jobId) {
          return errorResponse('INVALID_JOB_ID', 'Job ID is required.', 400, origin);
        }
        return await handleGetJob(jobId, env, origin);
      }

      if (request.method === 'DELETE' && path.startsWith('/api/jobs/')) {
        const user = await getRequestUser(request, env);
        if (!user) return errorResponse('UNAUTHORIZED', 'Sign in to delete videos.', 401, origin);
        const jobId = path.slice('/api/jobs/'.length).trim();
        if (!jobId) {
          return errorResponse('INVALID_JOB_ID', 'Job ID is required.', 400, origin);
        }
        return await handleDeleteJob(jobId, user, env, origin);
      }

      if (request.method === 'GET' && path.startsWith('/api/media/')) {
        const key = decodeURIComponent(path.slice('/api/media/'.length));
        const download = url.searchParams.get('download') === '1';
        return await handleGetMedia(key, env, origin, download);
      }

      return errorResponse('NOT_FOUND', `Route not found: ${path}`, 404, origin);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      return errorResponse('INTERNAL_ERROR', message, 500, origin);
    }
  },
};

async function getRequestUser(request: Request, env: Env): Promise<AuthUser | null> {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token || !env.AUTH_SECRET) return null;
  return await verifyToken(token, env.AUTH_SECRET);
}

async function handleSignup(request: Request, env: Env, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    email?: string;
    password?: string;
  } | null;
  const name = (body?.name || '').trim();
  const email = (body?.email || '').trim().toLowerCase();
  const password = body?.password || '';

  if (name.length < 2) return errorResponse('INVALID_NAME', 'Name must be at least 2 characters.', 400, origin);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse('INVALID_EMAIL', 'Please enter a valid email address.', 400, origin);
  }
  if (password.length < 6) {
    return errorResponse('INVALID_PASSWORD', 'Password must be at least 6 characters.', 400, origin);
  }
  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    return errorResponse('EMAIL_NOT_CONFIGURED', 'Email verification service is not configured.', 500, origin);
  }

  const existing = await env.DB.prepare(`SELECT id, is_verified FROM users WHERE email = ?`)
    .bind(email)
    .first<{ id: string; is_verified: number }>();

  const pwHash = await hashPassword(password);
  const now = new Date().toISOString();

  if (existing && existing.is_verified === 1) {
    return errorResponse('EMAIL_EXISTS', 'An account with this email already exists. Please sign in.', 409, origin);
  }

  if (existing) {
    await env.DB.prepare(`UPDATE users SET name = ?, password_hash = ? WHERE id = ?`)
      .bind(name, pwHash, existing.id)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, is_verified, created_at) VALUES (?, ?, ?, ?, 0, ?)`
    )
      .bind(crypto.randomUUID(), name, email, pwHash, now)
      .run();
  }

  const otp = generateOtpCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO email_otps (email, otp_code, expires_at) VALUES (?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET otp_code = excluded.otp_code, expires_at = excluded.expires_at`
  )
    .bind(email, otp, expiresAt)
    .run();

  await sendGmailOtp(env.GMAIL_USER, env.GMAIL_APP_PASSWORD, email, name, otp);
  return jsonResponse({ verification_required: true, email }, 201, origin);
}

async function handleVerifyOtp(request: Request, env: Env, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { email?: string; otp?: string } | null;
  const email = (body?.email || '').trim().toLowerCase();
  const otp = (body?.otp || '').trim();
  if (!email || otp.length !== 6) {
    return errorResponse('INVALID_OTP', 'Valid email and 6-digit code are required.', 400, origin);
  }

  const row = await env.DB.prepare(`SELECT otp_code, expires_at FROM email_otps WHERE email = ?`)
    .bind(email)
    .first<{ otp_code: string; expires_at: string }>();

  if (!row || row.otp_code !== otp) {
    return errorResponse('INVALID_OTP', 'Invalid verification code.', 400, origin);
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return errorResponse('OTP_EXPIRED', 'Verification code has expired. Please request a new one.', 400, origin);
  }

  await env.DB.prepare(`UPDATE users SET is_verified = 1 WHERE email = ?`).bind(email).run();
  await env.DB.prepare(`DELETE FROM email_otps WHERE email = ?`).bind(email).run();

  const user = await env.DB.prepare(`SELECT id, name, email FROM users WHERE email = ?`)
    .bind(email)
    .first<AuthUser>();

  if (!user || !env.AUTH_SECRET) {
    return errorResponse('AUTH_ERROR', 'Failed to create session.', 500, origin);
  }
  const token = await signToken(user, env.AUTH_SECRET);
  return jsonResponse({ token, user }, 200, origin);
}

async function handleResendOtp(request: Request, env: Env, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = (body?.email || '').trim().toLowerCase();
  if (!email || !env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    return errorResponse('INVALID_REQUEST', 'Valid email is required.', 400, origin);
  }
  const user = await env.DB.prepare(`SELECT name, is_verified FROM users WHERE email = ?`)
    .bind(email)
    .first<{ name: string; is_verified: number }>();
  if (!user) return errorResponse('NOT_FOUND', 'No account found for this email.', 404, origin);
  if (user.is_verified === 1) return errorResponse('ALREADY_VERIFIED', 'Account is already verified.', 400, origin);

  const otp = generateOtpCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO email_otps (email, otp_code, expires_at) VALUES (?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET otp_code = excluded.otp_code, expires_at = excluded.expires_at`
  )
    .bind(email, otp, expiresAt)
    .run();

  await sendGmailOtp(env.GMAIL_USER, env.GMAIL_APP_PASSWORD, email, user.name, otp);
  return jsonResponse({ sent: true }, 200, origin);
}

async function handleLogin(request: Request, env: Env, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = (body?.email || '').trim().toLowerCase();
  const password = body?.password || '';
  if (!email || !password) {
    return errorResponse('INVALID_CREDENTIALS', 'Email and password are required.', 400, origin);
  }

  const user = await env.DB.prepare(
    `SELECT id, name, email, password_hash, is_verified FROM users WHERE email = ?`
  )
    .bind(email)
    .first<AuthUser & { password_hash: string; is_verified: number }>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return errorResponse('INVALID_CREDENTIALS', 'Invalid email or password.', 401, origin);
  }

  if (user.is_verified !== 1) {
    return errorResponse('EMAIL_NOT_VERIFIED', 'Please verify your email with the 6-digit code first.', 403, origin);
  }
  if (!env.AUTH_SECRET) {
    return errorResponse('AUTH_ERROR', 'Auth secret not configured.', 500, origin);
  }

  const safeUser: AuthUser = { id: user.id, name: user.name, email: user.email };
  const token = await signToken(safeUser, env.AUTH_SECRET);
  return jsonResponse({ token, user: safeUser }, 200, origin);
}

async function enforceRateLimit(request: Request, env: Env, origin: string): Promise<Response | null> {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'local';
  const limit = Number(env.RATE_LIMIT_PER_HOUR || '10');
  const rate = await checkRateLimit(env.DB, ip, Number.isFinite(limit) ? limit : 10);
  if (!rate.allowed) {
    return errorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Hourly generation rate limit reached. Please try again later.',
      429,
      origin
    );
  }
  return null;
}

async function handleT2V(request: Request, env: Env, origin: string): Promise<Response> {
  const user = await getRequestUser(request, env);
  if (!user) return errorResponse('UNAUTHORIZED', 'Please sign in to generate videos.', 401, origin);

  const rateLimited = await enforceRateLimit(request, env, origin);
  if (rateLimited) return rateLimited;

  const body = (await request.json().catch(() => null)) as T2VRequestBody | null;
  if (!body) {
    return errorResponse('INVALID_JSON', 'Request body must be valid JSON.', 400, origin);
  }

  const promptCheck = validatePrompt(body.prompt);
  if (!promptCheck.ok) {
    return errorResponse('INVALID_PROMPT', promptCheck.message, 400, origin);
  }

  const settingsCheck = validateVideoSettings(body);
  if (!settingsCheck.ok) {
    return errorResponse('INVALID_SETTINGS', settingsCheck.message, 400, origin);
  }

  const advCheck = validateAdvancedSettings(body);
  if (!advCheck.ok) {
    return errorResponse('INVALID_SETTINGS', advCheck.message, 400, origin);
  }

  const jobId = crypto.randomUUID();
  const now = new Date().toISOString();
  const dims = dimensionsForAspect(settingsCheck.aspect_ratio);

  const job: JobRecord = {
    id: jobId,
    user_id: user.id,
    prompt: promptCheck.value,
    generation_type: 't2v',
    model_name: resolveT2VModelName(env.HF_T2V_SPACE_ID),
    space_id: env.HF_T2V_SPACE_ID,
    aspect_ratio: settingsCheck.aspect_ratio,
    resolution: settingsCheck.resolution,
    duration_seconds: settingsCheck.duration_seconds,
    status: 'queued',
    hf_event_id: null,
    input_image_key: null,
    output_video_key: null,
    error_code: null,
    error_message: null,
    created_at: now,
    updated_at: now,
  };

  await createJob(env.DB, job);

  const t2vPayload = env.HF_T2V_SPACE_ID.toLowerCase().includes('ltx-video')
    ? [
        promptCheck.value,
        advCheck.negative_prompt ?? 'worst quality, inconsistent motion, blurry, jittery, distorted',
        null,
        null,
        dims.height,
        dims.width,
        'text-to-video',
        settingsCheck.duration_seconds,
        advCheck.steps ?? 9,
        42,
        true,
        advCheck.guidance_scale ?? 1,
        true,
      ]
    : [promptCheck.value, dims.width, dims.height, settingsCheck.duration_seconds];

  const submitted = await submitGradioJob(
    env.HF_T2V_SPACE_ID,
    env.HF_T2V_API_NAME,
    t2vPayload,
    env.HF_TOKEN
  );

  if (!submitted.ok) {
    await updateJobState(env.DB, jobId, {
      status: 'failed',
      error_code: submitted.code,
      error_message: submitted.message,
    });
    const failedJob = await getJobById(env.DB, jobId);
    return jsonResponse({ job: failedJob ? toJobDTO(failedJob) : toJobDTO(job) }, 202, origin);
  }

  await updateJobState(env.DB, jobId, {
    status: 'processing',
    hf_event_id: submitted.eventId,
  });

  const updated = await getJobById(env.DB, jobId);
  return jsonResponse({ job: toJobDTO(updated ?? job) }, 202, origin);
}

async function handleI2V(request: Request, env: Env, origin: string): Promise<Response> {
  const user = await getRequestUser(request, env);
  if (!user) return errorResponse('UNAUTHORIZED', 'Please sign in to generate videos.', 401, origin);

  const rateLimited = await enforceRateLimit(request, env, origin);
  if (rateLimited) return rateLimited;

  const form = await request.formData().catch(() => null);
  if (!form) {
    return errorResponse('INVALID_FORM', 'Expected multipart/form-data payload.', 400, origin);
  }

  const rawFile = form.get('image') as unknown;
  if (!rawFile || typeof rawFile === 'string' || typeof (rawFile as Blob).arrayBuffer !== 'function') {
    return errorResponse('MISSING_IMAGE', 'An image file (JPG, JPEG, or PNG) is required.', 400, origin);
  }
  const file = rawFile as { arrayBuffer(): Promise<ArrayBuffer>; type: string };

  const maxMb = Number(env.MAX_IMAGE_UPLOAD_MB || '10');
  const maxBytes = (Number.isFinite(maxMb) ? maxMb : 10) * 1024 * 1024;
  const imageBytes = new Uint8Array(await file.arrayBuffer());
  const imgCheck = validateImageBuffer(imageBytes, file.type, maxBytes);
  if (!imgCheck.ok) {
    return errorResponse('INVALID_IMAGE', imgCheck.message, 400, origin);
  }

  const promptCheck = validatePrompt(form.get('prompt'));
  if (!promptCheck.ok) {
    return errorResponse('INVALID_PROMPT', promptCheck.message, 400, origin);
  }

  const settingsCheck = validateVideoSettings({
    aspect_ratio: form.get('aspect_ratio') ?? undefined,
    resolution: form.get('resolution') ?? undefined,
    duration_seconds: form.get('duration_seconds') ?? undefined,
  });
  if (!settingsCheck.ok) {
    return errorResponse('INVALID_SETTINGS', settingsCheck.message, 400, origin);
  }

  const advCheck = validateAdvancedSettings({
    negative_prompt: form.get('negative_prompt') ?? undefined,
    guidance_scale: form.get('guidance_scale') ?? undefined,
    steps: form.get('steps') ?? undefined,
  });
  if (!advCheck.ok) {
    return errorResponse('INVALID_SETTINGS', advCheck.message, 400, origin);
  }

  const jobId = crypto.randomUUID();
  const now = new Date().toISOString();
  const inputImageKey = `inputs/${jobId}.${imgCheck.ext}`;

  await env.MEDIA_KV.put(inputImageKey, imageBytes, {
    metadata: { contentType: imgCheck.normalizedMime },
  });

  const dims = dimensionsForAspect(settingsCheck.aspect_ratio);
  const job: JobRecord = {
    id: jobId,
    user_id: user.id,
    prompt: promptCheck.value,
    generation_type: 'i2v',
    model_name: DEFAULT_I2V_MODEL,
    space_id: env.HF_I2V_SPACE_ID,
    aspect_ratio: settingsCheck.aspect_ratio,
    resolution: settingsCheck.resolution,
    duration_seconds: settingsCheck.duration_seconds,
    status: 'queued',
    hf_event_id: null,
    input_image_key: inputImageKey,
    output_video_key: null,
    error_code: null,
    error_message: null,
    created_at: now,
    updated_at: now,
  };

  await createJob(env.DB, job);

  let uploadedGradioFile;
  try {
    uploadedGradioFile = await uploadImageToGradio(
      env.HF_I2V_SPACE_ID,
      imageBytes,
      `input.${imgCheck.ext}`,
      imgCheck.normalizedMime,
      env.HF_TOKEN
    );
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Failed to upload image to ZeroGPU Space.';
    const classified = classifyHfError(raw);
    await updateJobState(env.DB, jobId, {
      status: 'failed',
      error_code: classified.code,
      error_message: classified.message,
    });
    const failedJob = await getJobById(env.DB, jobId);
    return jsonResponse({ job: toJobDTO(failedJob ?? job) }, 202, origin);
  }

  const submitted = await submitGradioJob(
    env.HF_I2V_SPACE_ID,
    env.HF_I2V_API_NAME,
    [
      uploadedGradioFile,
      promptCheck.value,
      dims.height,
      dims.width,
      advCheck.negative_prompt ??
        'Bright tones, overexposed, static, blurred details, subtitles, watermark, text, signature',
      settingsCheck.duration_seconds,
      advCheck.guidance_scale ?? 1.0,
      advCheck.steps ?? 4,
      42,
      true,
    ],
    env.HF_TOKEN
  );

  if (!submitted.ok) {
    await updateJobState(env.DB, jobId, {
      status: 'failed',
      error_code: submitted.code,
      error_message: submitted.message,
    });
    const failedJob = await getJobById(env.DB, jobId);
    return jsonResponse({ job: toJobDTO(failedJob ?? job) }, 202, origin);
  }

  await updateJobState(env.DB, jobId, {
    status: 'processing',
    hf_event_id: submitted.eventId,
  });

  const updated = await getJobById(env.DB, jobId);
  return jsonResponse({ job: toJobDTO(updated ?? job) }, 202, origin);
}

async function handleGetJob(jobId: string, env: Env, origin: string): Promise<Response> {
  const job = await getJobById(env.DB, jobId);
  if (!job) {
    return errorResponse('JOB_NOT_FOUND', 'Generation job not found.', 404, origin);
  }

  if (job.status === 'processing' && job.hf_event_id) {
    const apiName = job.generation_type === 't2v' ? env.HF_T2V_API_NAME : env.HF_I2V_API_NAME;
    const poll = await pollGradioJob(job.space_id, apiName, job.hf_event_id, env.HF_TOKEN, 55000);

    if (poll.state === 'failed') {
      await updateJobState(env.DB, job.id, {
        status: 'failed',
        error_code: poll.code,
        error_message: poll.message,
      });
    } else if (poll.state === 'completed') {
      const headers: Record<string, string> = {};
      if (env.HF_TOKEN) {
        headers['Authorization'] = `Bearer ${env.HF_TOKEN}`;
      }
      const videoRes = await fetch(poll.videoUrl, { headers });
      if (!videoRes.ok || !videoRes.body) {
        await updateJobState(env.DB, job.id, {
          status: 'failed',
          error_code: 'STORAGE_ERROR',
          error_message: `Failed to download generated MP4 from Space (${resolveSpaceBaseUrl(job.space_id)}).`,
        });
      } else {
        const videoKey = `videos/${job.id}.mp4`;
        const videoBytes = await videoRes.arrayBuffer();
        await env.MEDIA_KV.put(videoKey, videoBytes, {
          metadata: { contentType: 'video/mp4' },
        });
        await updateJobState(env.DB, job.id, {
          status: 'completed',
          output_video_key: videoKey,
        });
      }
    }
  }

  const fresh = await getJobById(env.DB, job.id);
  return jsonResponse({ job: toJobDTO(fresh ?? job) }, 200, origin);
}

async function handleDeleteJob(jobId: string, user: AuthUser, env: Env, origin: string): Promise<Response> {
  const job = await getJobById(env.DB, jobId);
  if (!job) {
    return errorResponse('JOB_NOT_FOUND', 'Generation job not found.', 404, origin);
  }
  if (job.user_id && job.user_id !== user.id) {
    return errorResponse('FORBIDDEN', 'You can only delete your own videos.', 403, origin);
  }

  if (job.output_video_key) {
    await env.MEDIA_KV.delete(job.output_video_key);
  }
  if (job.input_image_key) {
    await env.MEDIA_KV.delete(job.input_image_key);
  }
  await deleteJobById(env.DB, jobId);

  return jsonResponse({ deleted: true, id: jobId }, 200, origin);
}

async function fetchSpaceHealth(spaceId: string, modelName: string): Promise<SpaceHealthInfo> {
  try {
    const res = await fetch(`https://huggingface.co/api/spaces/${spaceId}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        space_id: spaceId,
        model_name: modelName,
        stage: `HTTP_${res.status}`,
        hardware: 'unknown',
        available: false,
      };
    }
    const data = (await res.json()) as {
      runtime?: { stage?: string; hardware?: { current?: string; requested?: string } };
    };
    const stage = data.runtime?.stage || 'UNKNOWN';
    const hardware = data.runtime?.hardware?.current || data.runtime?.hardware?.requested || 'unknown';
    return {
      space_id: spaceId,
      model_name: modelName,
      stage,
      hardware,
      available: stage === 'RUNNING',
    };
  } catch {
    return {
      space_id: spaceId,
      model_name: modelName,
      stage: 'UNREACHABLE',
      hardware: 'unknown',
      available: false,
    };
  }
}

async function handleSystemStatus(env: Env, origin: string): Promise<Response> {
  const [{ stats }, t2vSpace, i2vSpace] = await Promise.all([
    listJobs(env.DB, 1),
    fetchSpaceHealth(env.HF_T2V_SPACE_ID, resolveT2VModelName(env.HF_T2V_SPACE_ID)),
    fetchSpaceHealth(env.HF_I2V_SPACE_ID, DEFAULT_I2V_MODEL),
  ]);

  const payload: SystemStatusResponse = {
    status: t2vSpace.available || i2vSpace.available ? 'ok' : 'degraded',
    backend_connected: true,
    realtime_transport: 'polling',
    stats,
    spaces: {
      t2v: t2vSpace,
      i2v: i2vSpace,
    },
    checked_at: new Date().toISOString(),
  };

  return jsonResponse(payload, 200, origin);
}

async function handleGetMedia(
  key: string,
  env: Env,
  origin: string,
  download: boolean
): Promise<Response> {
  if (!key || key.includes('..')) {
    return errorResponse('INVALID_KEY', 'Invalid media key.', 400, origin);
  }

  const { value, metadata } = await env.MEDIA_KV.getWithMetadata<{ contentType?: string }>(key, {
    type: 'stream',
  });
  if (!value) {
    return errorResponse('MEDIA_NOT_FOUND', 'Media object not found.', 404, origin);
  }

  const headers = new Headers(corsHeaders(origin));
  headers.set('Content-Type', metadata?.contentType || 'video/mp4');
  headers.set('Cache-Control', 'public, max-age=86400');
  if (download) {
    const filename = key.split('/').pop() || 'wan21-video.mp4';
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
  }

  return new Response(value, { status: 200, headers });
}
