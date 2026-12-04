import { getD1Database } from "@/lib/d1-db";

interface RateLimitRow {
  key: string;
  count: number;
  reset_at: number;
  lock_until: number;
}

const memoryStore = new Map<string, RateLimitRow>();
let rateLimitTableReady = false;

async function ensureRateLimitTable(): Promise<boolean> {
  if (rateLimitTableReady) return true;
  const d1 = await getD1Database();
  if (!d1) return false;
  try {
    await d1
      .prepare(
        `CREATE TABLE IF NOT EXISTS hiphim_rate_limits (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL DEFAULT 0,
          reset_at INTEGER NOT NULL DEFAULT 0,
          lock_until INTEGER NOT NULL DEFAULT 0
        )`
      )
      .run();
    rateLimitTableReady = true;
    return true;
  } catch (err) {
    console.warn("[RateLimit] Could not ensure D1 table:", err);
    return false;
  }
}

async function readEntry(key: string): Promise<RateLimitRow | null> {
  const d1 = await getD1Database();
  if (d1 && (await ensureRateLimitTable())) {
    try {
      const row = await d1
        .prepare("SELECT key, count, reset_at, lock_until FROM hiphim_rate_limits WHERE key = ?")
        .bind(key)
        .first<RateLimitRow>();
      return row ?? null;
    } catch (err) {
      console.warn("[RateLimit] D1 read fallback to memory:", err);
    }
  }
  return memoryStore.get(key) ?? null;
}

async function writeEntry(entry: RateLimitRow): Promise<void> {
  memoryStore.set(entry.key, entry);
  const d1 = await getD1Database();
  if (d1 && (await ensureRateLimitTable())) {
    try {
      await d1
        .prepare(
          `INSERT INTO hiphim_rate_limits (key, count, reset_at, lock_until)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET
             count = excluded.count,
             reset_at = excluded.reset_at,
             lock_until = excluded.lock_until`
        )
        .bind(entry.key, entry.count, entry.reset_at, entry.lock_until)
        .run();
    } catch (err) {
      console.warn("[RateLimit] D1 write warning:", err);
    }
  }
}

async function deleteEntry(key: string): Promise<void> {
  memoryStore.delete(key);
  const d1 = await getD1Database();
  if (d1 && (await ensureRateLimitTable())) {
    try {
      await d1.prepare("DELETE FROM hiphim_rate_limits WHERE key = ?").bind(key).run();
    } catch (err) {
      console.warn("[RateLimit] D1 delete warning:", err);
    }
  }
}

export async function checkCooldown(key: string): Promise<{ allowed: boolean; waitSeconds: number }> {
  const now = Date.now();
  const entry = await readEntry(key);
  if (entry && entry.reset_at > now) {
    return {
      allowed: false,
      waitSeconds: Math.max(1, Math.ceil((entry.reset_at - now) / 1000)),
    };
  }
  return { allowed: true, waitSeconds: 0 };
}

export async function setCooldown(key: string, cooldownMs: number): Promise<void> {
  const now = Date.now();
  await writeEntry({
    key,
    count: 1,
    reset_at: now + cooldownMs,
    lock_until: 0,
  });
}

export async function checkAttemptLockout(
  key: string
): Promise<{ locked: boolean; waitMinutes: number; count: number }> {
  const now = Date.now();
  const entry = await readEntry(key);
  if (!entry) {
    return { locked: false, waitMinutes: 0, count: 0 };
  }
  if (entry.lock_until > now) {
    return {
      locked: true,
      waitMinutes: Math.max(1, Math.ceil((entry.lock_until - now) / 60_000)),
      count: entry.count,
    };
  }
  if (entry.lock_until > 0 && entry.lock_until <= now) {
    await deleteEntry(key);
    return { locked: false, waitMinutes: 0, count: 0 };
  }
  return { locked: false, waitMinutes: 0, count: entry.count };
}

export async function recordFailedAttempt(
  key: string,
  maxAttempts: number,
  lockoutMs: number
): Promise<{ count: number; locked: boolean; remaining: number }> {
  const now = Date.now();
  const existing = await readEntry(key);
  const prevCount = existing && (existing.lock_until === 0 || existing.lock_until > now) ? existing.count : 0;
  const count = prevCount + 1;
  const locked = count >= maxAttempts;

  await writeEntry({
    key,
    count,
    reset_at: now + lockoutMs,
    lock_until: locked ? now + lockoutMs : 0,
  });

  return {
    count,
    locked,
    remaining: Math.max(0, maxAttempts - count),
  };
}

export async function clearAttemptLockout(key: string): Promise<void> {
  await deleteEntry(key);
}
