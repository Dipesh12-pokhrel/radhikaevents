import { redirect } from "next/navigation";
import AdminDashboardShell from "@/components/AdminDashboardShell";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!getSupabaseConfig()) redirect("/admin?setup=required");

  const admin = await getAuthenticatedAdmin();
  if (!admin) redirect("/admin?error=unauthorized");
  if (!admin.mfaVerified) redirect("/admin/mfa");

  return (
    <AdminDashboardShell email={admin.user.email ?? "Admin"} role={admin.role}>
      {children}
    </AdminDashboardShell>
  );
}
