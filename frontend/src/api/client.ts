import axios from 'axios';
import type { AuthUser, DashboardStatsData, SystemStatusData, T2VPayload, VideoJob } from '../types/video';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';
const TOKEN_KEY = 'chandru_studio_token';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 65000,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function resolveMediaUrl(relativePath: string | null, download = false): string | null {
  if (!relativePath) return null;
  const full = relativePath.startsWith('http') ? relativePath : `${API_BASE}${relativePath}`;
  return download ? `${full}?download=1` : full;
}

export function extractApiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string }; detail?: string } | undefined;
    if (data?.error?.message) return data.error.message;
    if (typeof data?.detail === 'string') return data.detail;
    return err.message || 'Network request failed.';
  }
  return err instanceof Error ? err.message : 'Unexpected error occurred.';
}

export async function signup(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ verification_required: boolean; email: string }> {
  const { data } = await api.post<{ verification_required: boolean; email: string }>(
    '/api/auth/signup',
    payload
  );
  return data;
}

export async function verifyOtp(payload: {
  email: string;
  otp: string;
}): Promise<{ token: string; user: AuthUser }> {
  const { data } = await api.post<{ token: string; user: AuthUser }>('/api/auth/verify-otp', payload);
  return data;
}

export async function resendOtp(email: string): Promise<void> {
  await api.post('/api/auth/resend-otp', { email });
}

export async function login(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const { data } = await api.post<{ token: string; user: AuthUser }>('/api/auth/login', payload);
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const { data } = await api.get<{ user: AuthUser }>('/api/auth/me');
  return data.user;
}

export async function generateTextToVideo(payload: T2VPayload): Promise<VideoJob> {
  const { data } = await api.post<{ job: VideoJob }>('/api/generate/t2v', payload);
  return data.job;
}

export async function generateImageToVideo(formData: FormData): Promise<VideoJob> {
  const { data } = await api.post<{ job: VideoJob }>('/api/generate/i2v', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.job;
}

export async function fetchJobs(): Promise<{ jobs: VideoJob[]; stats: DashboardStatsData }> {
  const { data } = await api.get<{ jobs: VideoJob[]; stats: DashboardStatsData }>('/api/jobs');
  return data;
}

export async function fetchJobStatus(jobId: string): Promise<VideoJob> {
  const { data } = await api.get<{ job: VideoJob }>(`/api/jobs/${jobId}`);
  return data.job;
}

export async function deleteJob(jobId: string): Promise<void> {
  await api.delete(`/api/jobs/${jobId}`);
}

export async function fetchSystemStatus(): Promise<SystemStatusData> {
  const { data } = await api.get<SystemStatusData>('/api/system');
  return data;
}
