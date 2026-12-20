import Link from "next/link";
import { FileImage, FileText, FolderKanban, MessageCircle } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin";

export default async function DashboardPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin || !admin.mfaVerified) {
    return (
      <div className="dashboard-content">
        <section className="panel data-error">
          <h2>Sign in required.</h2>
          <p>Your administrator session is no longer active.</p>
        </section>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const [publishedPhotos, totalCategories, allEnquiries, newEnquiries, recentEnquiries] = await Promise.all([
    supabase.from("photos").select("id", { count: "exact", head: true }).eq("is_published", true),
    supabase.from("categories").select("id", { count: "exact", head: true }),
    supabase.from("enquiries").select("id", { count: "exact", head: true }),
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase
      .from("enquiries")
      .select("id, full_name, event_type, status, created_at")
      .order("created_at", { ascending: false })
      .limit(5)
  ]);

  const error =
    publishedPhotos.error ||
    totalCategories.error ||
    allEnquiries.error ||
    newEnquiries.error ||
    recentEnquiries.error;

  if (error) {
    return (
      <div className="dashboard-content">
        <section className="panel data-error">
          <h2>Dashboard data is unavailable.</h2>
          <p>{error.message}</p>
          <p>Confirm that the database migrations have been applied and that the signed-in user is a super_admin.</p>
        </section>
      </div>
    );
  }

  const stats = [
    ["Published photos", publishedPhotos.count ?? 0, FileImage],
    ["Albums / Categories", totalCategories.count ?? 0, FolderKanban],
    ["Total enquiries", allEnquiries.count ?? 0, MessageCircle],
    ["New enquiries", newEnquiries.count ?? 0, FileText]
  ] as const;

  return (
    <div className="dashboard-content">
      <section className="stats-grid">
        {stats.map(([label, value, Icon]) => (
          <article key={label}>
            <div className="stat-icon">
              <Icon size={20} />
            </div>
            <p>{label}</p>
            <h2>{value.toLocaleString()}</h2>
          </article>
        ))}
      </section>
      <section className="panel bookings-panel">
        <div className="panel-head">
          <div>
            <p>CLIENT RELATIONSHIPS</p>
            <h3>Recent enquiries</h3>
          </div>
          <Link href="/admin/dashboard/enquiries">Manage enquiries</Link>
        </div>
        {recentEnquiries.data?.length ? (
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Event type</th>
                <th>Received</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentEnquiries.data.map((enquiry) => (
                <tr key={enquiry.id}>
                  <td>{enquiry.full_name}</td>
                  <td>{enquiry.event_type}</td>
                  <td>{new Date(enquiry.created_at).toLocaleDateString()}</td>
                  <td>
                    <span className={`status enquiry-status-${enquiry.status}`}>
                      {enquiry.status.replace("_", " ")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="table-state">No event enquiries yet.</div>
        )}
      </section>
    </div>
  );
}
