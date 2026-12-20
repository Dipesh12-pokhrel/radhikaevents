import Link from "next/link";
import { CalendarDays, FileText, MessageCircle, UserRound } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin";

export default async function DashboardPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) return <div className="dashboard-content"><section className="panel data-error"><h2>Sign in required.</h2><p>Your administrator session is no longer active.</p></section></div>;
  if (!["super_admin", "enquiry_manager"].includes(admin.role)) {
    return <div className="dashboard-content"><section className="panel data-error"><h2>Dashboard summary restricted.</h2><p>Your role can manage its assigned website sections from the sidebar.</p></section></div>;
  }

  const supabase = await createSupabaseServerClient();
  const [allEnquiries, newEnquiries, confirmedEnquiries, recentEnquiries] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }),
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "confirmed"),
    supabase.from("enquiries").select("id, full_name, event_type, status, created_at").order("created_at", { ascending: false }).limit(5)
  ]);
  const error = allEnquiries.error || newEnquiries.error || confirmedEnquiries.error || recentEnquiries.error;

  if (error) {
    return <div className="dashboard-content"><section className="panel data-error"><h2>Dashboard data is unavailable.</h2><p>{error.message}</p><p>Confirm that the database schema has been applied and that the signed-in user has an admin role.</p></section></div>;
  }

  const stats = [
    ["Total enquiries", allEnquiries.count ?? 0, MessageCircle],
    ["New enquiries", newEnquiries.count ?? 0, FileText],
    ["Confirmed enquiries", confirmedEnquiries.count ?? 0, CalendarDays],
    ["Latest received", recentEnquiries.data?.length ?? 0, UserRound]
  ] as const;

  return <div className="dashboard-content">
    <section className="stats-grid">{stats.map(([label, value, Icon]) => <article key={label}><div className="stat-icon"><Icon size={20} /></div><p>{label}</p><h2>{value.toLocaleString()}</h2></article>)}</section>
    <section className="panel bookings-panel">
      <div className="panel-head"><div><p>CLIENT RELATIONSHIPS</p><h3>Recent enquiries</h3></div><Link href="/admin/dashboard/enquiries">Manage enquiries</Link></div>
      {recentEnquiries.data?.length ? <table><thead><tr><th>Customer</th><th>Event type</th><th>Received</th><th>Status</th></tr></thead><tbody>
        {recentEnquiries.data.map((enquiry) => <tr key={enquiry.id}><td>{enquiry.full_name}</td><td>{enquiry.event_type}</td><td>{new Date(enquiry.created_at).toLocaleDateString()}</td><td><span className={`status enquiry-status-${enquiry.status}`}>{enquiry.status.replace("_", " ")}</span></td></tr>)}
      </tbody></table> : <div className="table-state">No event enquiries yet.</div>}
    </section>
  </div>;
}
