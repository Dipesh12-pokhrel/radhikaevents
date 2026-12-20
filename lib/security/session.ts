import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";
import { hashIdentifier } from "@/lib/security/request";
import { logAdminAudit } from "@/lib/security/audit";

export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const ABSOLUTE_LIFETIME_MS = 8 * 60 * 60 * 1000; // 8 hours
export const REAUTH_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export function getAdminSessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-radhika_admin_sid" : "radhika_admin_sid";
}

export function summarizeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  return ua.replace(/[\r\n]+/g, " ").trim().slice(0, 180) || "Unknown device";
}

export type ActiveAdminSession = {
  id: string;
  userId: string;
  reauthAt: string | null;
  isRecentlyReauthenticated: boolean;
  createdAt: string;
  expiresAt: string;
};

export async function createAdminSession(params: {
  userId: string;
  userAgent: string | null;
}): Promise<{ rawToken: string; sessionId: string; expiresAt: Date }> {
  const service = createSupabaseServiceClient();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashIdentifier(rawToken);
  const uaSummary = summarizeUserAgent(params.userAgent);
  const uaHash = hashIdentifier(uaSummary);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ABSOLUTE_LIFETIME_MS);

  const { data, error } = await service
    .from("admin_sessions")
    .insert({
      user_id: params.userId,
      token_hash: tokenHash,
      user_agent_hash: uaHash,
      user_agent_summary: uaSummary,
      created_at: now.toISOString(),
      last_active_at: now.toISOString(),
      expires_at: expiresAt.toISOString()
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(`Failed to create server session: ${error?.message ?? "unknown"}`);
  }

  return { rawToken, sessionId: data.id, expiresAt };
}

export async function setAdminSessionCookie(rawToken: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";
  cookieStore.set(getAdminSessionCookieName(), rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";
  cookieStore.set(getAdminSessionCookieName(), "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
}

export async function validateAndTouchAdminSession(
  userId: string,
  userAgent: string | null
): Promise<ActiveAdminSession | null> {
  if (!getSupabaseServiceConfig()) return null;

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(getAdminSessionCookieName())?.value;
  if (!rawToken || rawToken.length !== 64) return null;

  const tokenHash = hashIdentifier(rawToken);
  const service = createSupabaseServiceClient();
  const now = new Date();

  const { data: session, error } = await service
    .from("admin_sessions")
    .select("id, user_id, user_agent_hash, created_at, last_active_at, expires_at, reauth_at, revoked_at")
    .eq("token_hash", tokenHash)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !session || session.revoked_at) return null;

  const expiresAt = new Date(session.expires_at);
  const lastActiveAt = new Date(session.last_active_at);

  // Enforce 8h absolute lifetime and 30m idle timeout
  if (expiresAt <= now || now.getTime() - lastActiveAt.getTime() > IDLE_TIMEOUT_MS) {
    await service.from("admin_sessions").update({ revoked_at: now.toISOString() }).eq("id", session.id);
    return null;
  }

  const uaSummary = summarizeUserAgent(userAgent);
  const uaHash = hashIdentifier(uaSummary);

  // Log User-Agent changes during a session without hard-binding to IP
  if (session.user_agent_hash !== uaHash) {
    await logAdminAudit({
      actorId: userId,
      action: "admin_session_ua_changed",
      entity: "admin_sessions",
      entityId: session.id,
      metadata: { new_ua: uaSummary }
    });
  }

  await service
    .from("admin_sessions")
    .update({
      last_active_at: now.toISOString(),
      user_agent_hash: uaHash,
      user_agent_summary: uaSummary
    })
    .eq("id", session.id);

  const reauthAtMs = session.reauth_at ? new Date(session.reauth_at).getTime() : 0;
  const isRecentlyReauthenticated = reauthAtMs > 0 && now.getTime() - reauthAtMs <= REAUTH_WINDOW_MS;

  return {
    id: session.id,
    userId: session.user_id,
    reauthAt: session.reauth_at,
    isRecentlyReauthenticated,
    createdAt: session.created_at,
    expiresAt: session.expires_at
  };
}

export async function markSessionReauthenticated(sessionId: string): Promise<void> {
  if (!getSupabaseServiceConfig()) return;
  const service = createSupabaseServiceClient();
  await service
    .from("admin_sessions")
    .update({ reauth_at: new Date().toISOString() })
    .eq("id", sessionId);
}

export async function revokeCurrentAdminSession(): Promise<void> {
  if (!getSupabaseServiceConfig()) return;
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(getAdminSessionCookieName())?.value;
  if (!rawToken || rawToken.length !== 64) return;
  const tokenHash = hashIdentifier(rawToken);
  const service = createSupabaseServiceClient();
  await service
    .from("admin_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("revoked_at", null);
}

export async function revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<void> {
  if (!getSupabaseServiceConfig()) return;
  const service = createSupabaseServiceClient();
  let query = service
    .from("admin_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (exceptSessionId) {
    query = query.neq("id", exceptSessionId);
  }
  await query;
}
