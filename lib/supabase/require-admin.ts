import { getSupabaseConfig } from "./config";
import { getAuthenticatedAdmin } from "./admin";

type AuthenticatedAdmin = NonNullable<Awaited<ReturnType<typeof getAuthenticatedAdmin>>>;
type AdminAccess = { admin: AuthenticatedAdmin; error?: never; status?: never } | { admin?: never; error: string; status: number };

export async function requireAdminAccess(roles?: readonly string[]): Promise<AdminAccess> {
  if (!getSupabaseConfig()) return { error: "Supabase is not configured.", status: 503 };

  let admin: AuthenticatedAdmin | null;
  try {
    admin = await getAuthenticatedAdmin();
  } catch (error) {
    console.error("Could not verify admin access:", error);
    return { error: "Admin access could not be verified.", status: 503 };
  }

  if (!admin) return { error: "Authentication required.", status: 401 };
  if (roles && !roles.includes(admin.role)) {
    return { error: "You don't have permission to perform this action.", status: 403 };
  }
  return { admin };
}
