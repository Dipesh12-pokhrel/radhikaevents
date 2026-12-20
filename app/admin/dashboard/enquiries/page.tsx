"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

type EnquiryStatus = "new" | "contacted" | "in_discussion" | "confirmed" | "completed" | "cancelled";
type Enquiry = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  event_type: string;
  event_date: string | null;
  expected_guests: number | null;
  location: string | null;
  estimated_budget_npr: number | null;
  requirements: string | null;
  status: EnquiryStatus;
  created_at: string;
};

const statuses: EnquiryStatus[] = ["new", "contacted", "in_discussion", "confirmed", "completed", "cancelled"];
const statusNames: Record<EnquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  in_discussion: "In Discussion",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled"
};
function isEnquiryStatus(value: string): value is EnquiryStatus {
  return statuses.some((status) => status === value);
}

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/enquiries")
      .then(async (response) => {
        const result = await response.json() as { enquiries?: Enquiry[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Enquiries could not be loaded.");
        if (active) setEnquiries(result.enquiries ?? []);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Enquiries could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return enquiries.filter((enquiry) => {
      const matchesStatus = statusFilter === "all" || enquiry.status === statusFilter;
      const matchesSearch = !needle || [enquiry.full_name, enquiry.email, enquiry.phone, enquiry.event_type].some((value) => value.toLowerCase().includes(needle));
      return matchesStatus && matchesSearch;
    });
  }, [enquiries, query, statusFilter]);

  async function updateStatus(id: string, status: EnquiryStatus) {
    setError("");
    setUpdating(id);
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ id, status })
      });
      const result = await response.json() as { enquiry?: { id: string; status: EnquiryStatus }; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "The status could not be updated.");
      const updatedEnquiry = result.enquiry;
      if (!updatedEnquiry) throw new Error("The server returned no updated enquiry.");
      setEnquiries((current) => current.map((enquiry) => enquiry.id === id ? { ...enquiry, status: updatedEnquiry.status } : enquiry));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The status could not be updated.");
    } finally {
      setUpdating("");
    }
  }

  return <div className="dashboard-content">
    <section className="panel enquiries-panel">
      <div className="panel-head"><div><p>CLIENT RELATIONSHIPS</p><h3>Event enquiries</h3></div><span className="enquiry-count">{enquiries.length} total</span></div>
      <div className="enquiry-controls">
        <label className="enquiry-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email, phone, event" /></label>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by enquiry status">
          <option value="all">All statuses</option>
          {statuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}
        </select>
      </div>
      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {loading ? <p className="table-state">Loading enquiries…</p> : filtered.length === 0 ? <p className="table-state">No enquiries match this view.</p> :
        <div className="enquiries-table-wrap"><table className="enquiries-table"><thead><tr><th>Customer</th><th>Event</th><th>Date / guests</th><th>Budget</th><th>Requirements</th><th>Status</th></tr></thead>
          <tbody>{filtered.map((enquiry) => <tr key={enquiry.id}>
            <td><b>{enquiry.full_name}</b><a href={`mailto:${encodeURIComponent(enquiry.email)}`}>{enquiry.email}</a><a href={`tel:${encodeURIComponent(enquiry.phone)}`}>{enquiry.phone}</a></td>
            <td>{enquiry.event_type}<small>{enquiry.location || "Location not provided"}</small></td>
            <td>{enquiry.event_date || "Date flexible"}<small>{enquiry.expected_guests ? `${enquiry.expected_guests.toLocaleString()} guests` : "Guest count not provided"}</small></td>
            <td>{enquiry.estimated_budget_npr ? `NPR ${enquiry.estimated_budget_npr.toLocaleString()}` : "Not provided"}</td>
            <td className="requirements-cell">{enquiry.requirements || "—"}</td>
            <td><select className={`status-select status-${enquiry.status}`} value={enquiry.status} disabled={updating === enquiry.id} onChange={(event) => { if (isEnquiryStatus(event.target.value)) void updateStatus(enquiry.id, event.target.value); }} aria-label={`Update status for ${enquiry.full_name}`}>{statuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}</select></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}
