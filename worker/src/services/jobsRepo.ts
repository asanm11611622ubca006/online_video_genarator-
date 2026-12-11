import type { DashboardStats, JobDTO, JobRecord, JobStatus } from '../types';

export function toJobDTO(record: JobRecord): JobDTO {
  return {
    ...record,
    output_video_url: record.output_video_key ? `/api/media/${record.output_video_key}` : null,
    input_image_url: record.input_image_key ? `/api/media/${record.input_image_key}` : null,
  };
}

export async function createJob(db: D1Database, job: JobRecord): Promise<void> {
  await db
    .prepare(
      `INSERT INTO jobs (
        id, user_id, prompt, generation_type, model_name, space_id,
        aspect_ratio, resolution, duration_seconds, status,
        hf_event_id, input_image_key, output_video_key,
        error_code, error_message, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      job.id,
      job.user_id ?? null,
      job.prompt,
      job.generation_type,
      job.model_name,
      job.space_id,
      job.aspect_ratio,
      job.resolution,
      job.duration_seconds,
      job.status,
      job.hf_event_id,
      job.input_image_key,
      job.output_video_key,
      job.error_code,
      job.error_message,
      job.created_at,
      job.updated_at
    )
    .run();
}

export async function updateJobState(
  db: D1Database,
  id: string,
  fields: {
    status?: JobStatus;
    hf_event_id?: string | null;
    output_video_key?: string | null;
    error_code?: string | null;
    error_message?: string | null;
  }
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE jobs SET
        status = COALESCE(?, status),
        hf_event_id = COALESCE(?, hf_event_id),
        output_video_key = COALESCE(?, output_video_key),
        error_code = COALESCE(?, error_code),
        error_message = COALESCE(?, error_message),
        updated_at = ?
       WHERE id = ?`
    )
    .bind(
      fields.status ?? null,
      fields.hf_event_id ?? null,
      fields.output_video_key ?? null,
      fields.error_code ?? null,
      fields.error_message ?? null,
      now,
      id
    )
    .run();
}

export async function getJobById(db: D1Database, id: string): Promise<JobRecord | null> {
  const row = await db.prepare(`SELECT * FROM jobs WHERE id = ?`).bind(id).first<JobRecord>();
  return row ?? null;
}

export async function deleteJobById(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare(`DELETE FROM jobs WHERE id = ?`).bind(id).run();
  return (result.meta?.changes ?? 0) > 0;
}

export async function listJobs(
  db: D1Database,
  limit = 50,
  userId?: string | null
): Promise<{ jobs: JobDTO[]; stats: DashboardStats }> {
  const rows = userId
    ? await db
        .prepare(`SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`)
        .bind(userId, limit)
        .all<JobRecord>()
    : await db.prepare(`SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?`).bind(limit).all<JobRecord>();

  const counts = userId
    ? await db
        .prepare(
          `SELECT
            COUNT(*) as total,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) as completed,
            COALESCE(SUM(CASE WHEN status IN ('queued', 'processing') THEN 1 ELSE 0 END), 0) as processing,
            COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) as failed
           FROM jobs WHERE user_id = ?`
        )
        .bind(userId)
        .first<DashboardStats>()
    : await db
        .prepare(
          `SELECT
            COUNT(*) as total,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) as completed,
            COALESCE(SUM(CASE WHEN status IN ('queued', 'processing') THEN 1 ELSE 0 END), 0) as processing,
            COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) as failed
           FROM jobs`
        )
        .first<DashboardStats>();

  return {
    jobs: (rows.results ?? []).map(toJobDTO),
    stats: counts ?? { total: 0, completed: 0, processing: 0, failed: 0 },
  };
}
