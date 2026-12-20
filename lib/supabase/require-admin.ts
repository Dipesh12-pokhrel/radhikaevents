import { getSupabaseConfig } from "./config";
import { getAuthenticatedAdmin, type AuthenticatedAdmin } from "./admin";

type AdminAccess =
  | { admin: AuthenticatedAdmin; error?: never; status?: never; code?: never }
  | { admin?: never; error: string; status: number; code?: string };

export async function requireAdminAccess(options?: {
  allowUnverifiedMfa?: boolean;
  allowPasswordChangePending?: boolean;
  requireRecentReauth?: boolean;
}): Promise<AdminAccess> {
  if (!getSupabaseConfig()) {
    return { error: "Supabase is not configured.", status: 503 };
  }

  let admin: AuthenticatedAdmin | null;
  try {
    admin = await getAuthenticatedAdmin();
  } catch (error) {
    console.error("Could not verify admin access:", error);
    return { error: "Admin access could not be verified.", status: 503 };
  }

  if (!admin) {
    return { error: "Authentication required.", status: 401 };
  }

  if (!options?.allowPasswordChangePending && admin.mustChangePassword) {
    return { error: "Password change required before continuing.", status: 403, code: "PASSWORD_CHANGE_REQUIRED" };
  }

  if (!options?.allowUnverifiedMfa && admin.nextLevel === "aal2" && !admin.mfaVerified) {
    return { error: "Multi-factor authentication is required.", status: 403, code: "MFA_REQUIRED" };
  }

  if (options?.requireRecentReauth && !admin.session.isRecentlyReauthenticated) {
    return {
      error: "Please re-enter your password to confirm this sensitive action.",
      status: 403,
      code: "REAUTH_REQUIRED"
    };
  }

  return { admin };
}
