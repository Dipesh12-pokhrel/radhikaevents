import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";
import { hashIdentifier } from "@/lib/security/request";

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
  justLocked?: boolean;
};

type RateLimitConfig = {
  scope: string;
  identifier: string;
  maxAttempts: number;
  windowSeconds: number;
  lockoutBaseSeconds?: number;
  maxLockoutSeconds?: number;
};

/**
 * Atomic persistent rate limit check + increment via PostgreSQL RPC.
 */
export async function checkAndIncrementRateLimit(config: RateLimitConfig): Promise<RateLimitResult> {
  if (!getSupabaseServiceConfig()) {
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  const key = `${config.scope}:${hashIdentifier(config.identifier)}`;
  const supabase = createSupabaseServiceClient();

  const { data, error } = await supabase.rpc("check_and_increment_rate_limit", {
    p_key: key,
    p_max_attempts: config.maxAttempts,
    p_window_seconds: config.windowSeconds,
    p_lockout_base_seconds: config.lockoutBaseSeconds ?? 15,
    p_max_lockout_seconds: config.maxLockoutSeconds ?? 900
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    console.error("Atomic rate limit RPC failed:", error?.message);
    return { allowed: false, retryAfterSeconds: 60, remaining: 0 };
  }

  const row = data[0] as {
    allowed: boolean;
    retry_after_seconds: number;
    remaining: number;
    just_locked: boolean;
  };

  return {
    allowed: Boolean(row.allowed),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
    remaining: Number(row.remaining ?? 0),
    justLocked: Boolean(row.just_locked)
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
