import Link from "next/link";
import { ShieldCheck, KeyRound, Lock } from "lucide-react";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin";

export default async function AdminSettingsPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) return null;

  return (
    <div className="dashboard-content">
      <div className="content-manager-heading">
        <div>
          <p className="eyebrow dark">SECURITY &amp; ACCOUNT</p>
          <h2>Admin Settings</h2>
          <p>Manage your administrator credentials and security posture.</p>
        </div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <article>
          <div className="stat-icon">
            <ShieldCheck size={20} />
          </div>
          <p>Role &amp; MFA Status</p>
          <h2 style={{ fontSize: 20 }}>
            {admin.role} · {admin.mfaVerified ? "MFA Verified (AAL2)" : "MFA Pending"}
          </h2>
        </article>
        <article>
          <div className="stat-icon">
            <Lock size={20} />
          </div>
          <p>Signed-in Account</p>
          <h2 style={{ fontSize: 18, wordBreak: "break-all" }}>{admin.user.email}</h2>
        </article>
        <article>
          <div className="stat-icon">
            <KeyRound size={20} />
          </div>
          <p>Password Management</p>
          <div style={{ marginTop: 10 }}>
            <Link className="button navy small" href="/admin/reset-password">
              Change Password
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
