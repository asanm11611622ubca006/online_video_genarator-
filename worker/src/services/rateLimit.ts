export async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function checkRateLimit(
  db: D1Database,
  clientIp: string,
  limitPerHour: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(nowSec / 3600) * 3600;
  const resetAt = windowStart + 3600;
  const ipHash = await hashIp(clientIp || 'unknown');

  await db
    .prepare(
      `INSERT INTO rate_limits (ip_hash, window_start, request_count)
       VALUES (?, ?, 1)
       ON CONFLICT(ip_hash, window_start)
       DO UPDATE SET request_count = request_count + 1`
    )
    .bind(ipHash, windowStart)
    .run();

  const row = await db
    .prepare(`SELECT request_count FROM rate_limits WHERE ip_hash = ? AND window_start = ?`)
    .bind(ipHash, windowStart)
    .first<{ request_count: number }>();

  const count = row?.request_count ?? 1;
  const allowed = count <= limitPerHour;
  return {
    allowed,
    remaining: Math.max(0, limitPerHour - count),
    resetAt,
  };
}
