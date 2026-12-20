import { createSupabaseServerClient } from "./server";

export async function getAuthenticatedAdmin() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) throw new Error(`Unable to verify the current session: ${error.message}`);
  if (!data.user) return null;

  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (adminError) throw new Error(`Unable to verify administrator access: ${adminError.message}`);
  if (!admin) return null;

  return { supabase, user: data.user, role: admin.role as string };
}
