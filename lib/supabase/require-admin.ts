import { getSupabaseConfig } from "./config";
import { getAuthenticatedAdmin, type AuthenticatedAdmin } from "./admin";

type AdminAccess =
  | { admin: AuthenticatedAdmin; error?: never; status?: never }
  | { admin?: never; error: string; status: number };

export async function requireAdminAccess(options?: { allowUnverifiedMfa?: boolean }): Promise<AdminAccess> {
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

  // super_admin requires MFA (aal2) for all dashboard operations except MFA enrollment/verification itself.
  if (!options?.allowUnverifiedMfa && !admin.mfaVerified) {
    return { error: "Multi-factor authentication is required.", status: 403 };
  }

  return { admin };
}
