import { redirect } from "next/navigation";
import AdminDashboardShell from "@/components/AdminDashboardShell";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!getSupabaseConfig()) redirect("/admin/login?setup=required");

  const admin = await getAuthenticatedAdmin();
  if (!admin) redirect("/admin/login?error=unauthorized");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (admin.nextLevel === "aal2" && !admin.mfaVerified) redirect("/admin/mfa");

  return (
    <AdminDashboardShell email={admin.user.email ?? "Admin"} role={admin.role}>
      {children}
    </AdminDashboardShell>
  );
}
