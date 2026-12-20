import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";
import { hashIdentifier } from "@/lib/security/request";

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

type RateLimitConfig = {
  scope: string;
  identifier: string;
  maxAttempts: number;
  windowSeconds: number;
  lockoutBaseSeconds?: number;
  maxLockoutSeconds?: number;
};

export async function checkRateLimit(config: RateLimitConfig): Promise<RateLimitResult> {
  if (!getSupabaseServiceConfig()) {
    // Fail closed if service key is not configured for security-critical rate limiting.
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  const key = `${config.scope}:${hashIdentifier(config.identifier)}`;
  const supabase = createSupabaseServiceClient();
  const now = new Date();

  const { data: existing, error } = await supabase
    .from("rate_limits")
    .select("key, attempts, window_start, locked_until")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    console.error("Rate limit lookup failed:", error.message);
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  if (existing?.locked_until) {
    const lockedUntil = new Date(existing.locked_until);
    if (lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000));
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }
  }

  if (!existing) {
    return { allowed: true, retryAfterSeconds: 0, remaining: config.maxAttempts };
  }

  const windowStart = new Date(existing.window_start);
  const windowExpiresAt = new Date(windowStart.getTime() + config.windowSeconds * 1000);
  if (windowExpiresAt <= now) {
    return { allowed: true, retryAfterSeconds: 0, remaining: config.maxAttempts };
  }

  const remaining = Math.max(0, config.maxAttempts - existing.attempts);
  if (remaining === 0) {
    const retryAfterSeconds = Math.max(1, Math.ceil((windowExpiresAt.getTime() - now.getTime()) / 1000));
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0, remaining };
}

export async function recordRateLimitHit(config: RateLimitConfig): Promise<RateLimitResult> {
  if (!getSupabaseServiceConfig()) {
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  const key = `${config.scope}:${hashIdentifier(config.identifier)}`;
  const supabase = createSupabaseServiceClient();
  const now = new Date();

  const { data: existing, error } = await supabase
    .from("rate_limits")
    .select("key, attempts, window_start, locked_until")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    console.error("Rate limit read failed:", error.message);
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  const windowStart = existing ? new Date(existing.window_start) : now;
  const windowExpired = !existing || windowStart.getTime() + config.windowSeconds * 1000 <= now.getTime();
  const nextAttempts = windowExpired ? 1 : existing.attempts + 1;
  const nextWindowStart = windowExpired ? now.toISOString() : existing.window_start;

  let lockedUntil: string | null = null;
  let retryAfterSeconds = 0;

  if (nextAttempts >= config.maxAttempts) {
    const baseLock = config.lockoutBaseSeconds ?? config.windowSeconds;
    const maxLock = config.maxLockoutSeconds ?? 3600;
    const exponent = Math.max(0, nextAttempts - config.maxAttempts);
    const lockSeconds = Math.min(maxLock, baseLock * Math.pow(2, exponent));
    lockedUntil = new Date(now.getTime() + lockSeconds * 1000).toISOString();
    retryAfterSeconds = lockSeconds;
  }

  const { error: upsertError } = await supabase.from("rate_limits").upsert(
    {
      key,
      attempts: nextAttempts,
      window_start: nextWindowStart,
      locked_until: lockedUntil,
      updated_at: now.toISOString()
    },
    { onConflict: "key" }
  );

  if (upsertError) {
    console.error("Rate limit write failed:", upsertError.message);
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  return {
    allowed: nextAttempts <= config.maxAttempts && !lockedUntil,
    retryAfterSeconds,
    remaining: Math.max(0, config.maxAttempts - nextAttempts)
  };
}

export async function clearRateLimit(scope: string, identifier: string): Promise<void> {
  if (!getSupabaseServiceConfig()) return;
  const key = `${scope}:${hashIdentifier(identifier)}`;
  const supabase = createSupabaseServiceClient();
  const { error } = await supabase.from("rate_limits").delete().eq("key", key);
  if (error) {
    console.error("Rate limit clear failed:", error.message);
  }
}
