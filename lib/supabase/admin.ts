import { createSupabaseServerClient } from "./server";

export type AuthenticatedAdmin = {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: NonNullable<Awaited<ReturnType<Awaited<ReturnType<typeof createSupabaseServerClient>>["auth"]["getUser"]>>["data"]["user"]>;
  role: "super_admin";
  aal: "aal1" | "aal2";
  nextLevel: "aal1" | "aal2";
  mfaVerified: boolean;
};

export async function getAuthenticatedAdmin(): Promise<AuthenticatedAdmin | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) return null;

  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (adminError) {
    throw new Error(`Unable to verify administrator access: ${adminError.message}`);
  }

  // Only super_admin is permitted dashboard access.
  if (!admin || admin.role !== "super_admin") {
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
    aal,
    nextLevel,
    mfaVerified: aal === "aal2"
  };
}
