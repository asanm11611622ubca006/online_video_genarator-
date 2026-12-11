export type GenerationType = 't2v' | 'i2v';
export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';
export type AspectRatio = '16:9' | '9:16' | '1:1';
export type Resolution = '480p';

export interface VideoJob {
  id: string;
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
  output_video_url: string | null;
  input_image_url: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardStatsData {
  total: number;
  completed: number;
  processing: number;
  failed: number;
}

export interface T2VPayload {
  prompt: string;
  aspect_ratio: AspectRatio;
  resolution: Resolution;
  duration_seconds: number;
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

export interface SystemStatusData {
  status: 'ok' | 'degraded';
  backend_connected: boolean;
  realtime_transport: 'polling';
  stats: DashboardStatsData;
  spaces: {
    t2v: SpaceHealthInfo;
    i2v: SpaceHealthInfo;
  };
  checked_at: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}
