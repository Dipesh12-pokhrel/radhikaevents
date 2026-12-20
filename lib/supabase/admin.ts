import { headers } from "next/headers";
import { createSupabaseServerClient } from "./server";
import { validateAndTouchAdminSession, type ActiveAdminSession } from "@/lib/security/session";

export type AuthenticatedAdmin = {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: NonNullable<
    Awaited<ReturnType<Awaited<ReturnType<typeof createSupabaseServerClient>>["auth"]["getUser"]>>["data"]["user"]
  >;
  role: "super_admin";
  isActive: boolean;
  mustChangePassword: boolean;
  aal: "aal1" | "aal2";
  nextLevel: "aal1" | "aal2";
  mfaVerified: boolean;
  session: ActiveAdminSession;
};

export async function getAuthenticatedAdmin(): Promise<AuthenticatedAdmin | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) return null;

  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("role, is_active, must_change_password")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (adminError) {
    throw new Error(`Unable to verify administrator access: ${adminError.message}`);
  }

  if (!admin || admin.role !== "super_admin" || !admin.is_active) {
    return null;
  }

  const hdrs = await headers();
  const userAgent = hdrs.get("user-agent");
  const session = await validateAndTouchAdminSession(data.user.id, userAgent);
  if (!session) {
    return null;
  }

  const { data: aalData, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError) {
    throw new Error(`Unable to verify MFA status: ${aalError.message}`);
  }

  const aal = (aalData?.currentLevel === "aal2" ? "aal2" : "aal1") as "aal1" | "aal2";
  const nextLevel = (aalData?.nextLevel === "aal2" ? "aal2" : "aal1") as "aal1" | "aal2";

  return {
    supabase,
    user: data.user,
    role: "super_admin",
    isActive: Boolean(admin.is_active),
    mustChangePassword: Boolean(admin.must_change_password),
    aal,
    nextLevel,
    mfaVerified: aal === "aal2",
    session
  };
}
