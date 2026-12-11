export type GenerationType = 't2v' | 'i2v';

export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type Resolution = '480p';

export interface Env {
  DB: D1Database;
  MEDIA_KV: KVNamespace;
  HF_TOKEN?: string;
  GMAIL_USER?: string;
  GMAIL_APP_PASSWORD?: string;
  AUTH_SECRET?: string;
  HF_T2V_SPACE_ID: string;
  HF_T2V_API_NAME: string;
  HF_I2V_SPACE_ID: string;
  HF_I2V_API_NAME: string;
  RATE_LIMIT_PER_HOUR: string;
  MAX_IMAGE_UPLOAD_MB: string;
  CORS_ORIGIN: string;
}

export interface JobRecord {
  id: string;
  user_id?: string | null;
  prompt: string;
  generation_type: GenerationType;
  model_name: string;
  space_id: string;
  aspect_ratio: AspectRatio;
  resolution: Resolution;
  duration_seconds: number;
  status: JobStatus;
  hf_event_id: string | null;
  input_image_key: string | null;
  output_video_key: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobDTO extends JobRecord {
  output_video_url: string | null;
  input_image_url: string | null;
}

export interface DashboardStats {
  total: number;
  completed: number;
  processing: number;
  failed: number;
}

export interface T2VRequestBody {
  prompt: string;
  aspect_ratio?: AspectRatio;
  resolution?: Resolution;
  duration_seconds?: number;
  model?: string;
  negative_prompt?: string;
  guidance_scale?: number;
  steps?: number;
}

export interface SpaceHealthInfo {
  space_id: string;
  model_name: string;
  stage: string;
  hardware: string;
  available: boolean;
}

export interface SystemStatusResponse {
  status: 'ok' | 'degraded';
  backend_connected: boolean;
  realtime_transport: 'polling';
  stats: DashboardStats;
  spaces: {
    t2v: SpaceHealthInfo;
    i2v: SpaceHealthInfo;
  };
  checked_at: string;
}
