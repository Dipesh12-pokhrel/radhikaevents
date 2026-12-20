"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Mail, Search, Trash2, X } from "lucide-react";

type EnquiryStatus = "new" | "read" | "contacted" | "in_discussion" | "confirmed" | "completed" | "cancelled";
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
  admin_notes: string | null;
  email_status: "pending" | "sent" | "failed";
  email_attempts: number;
  email_last_error: string | null;
  created_at: string;
};

const statuses: EnquiryStatus[] = ["new", "read", "contacted", "in_discussion", "confirmed", "completed", "cancelled"];
const statusNames: Record<EnquiryStatus, string> = {
  new: "New",
  read: "Read",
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
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [updating, setUpdating] = useState("");

  const [selected, setSelected] = useState<Enquiry | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [retryingId, setRetryingId] = useState("");

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        status: statusFilter,
        q: query.trim()
      });
      const response = await fetch(`/api/admin/enquiries?${params.toString()}`);
      const result = (await response.json()) as {
        enquiries?: Enquiry[];
        total?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Enquiries could not be loaded.");
      setEnquiries(result.enquiries ?? []);
      setTotal(result.total ?? 0);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Enquiries could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, query]);

  useEffect(() => {
    void loadEnquiries();
  }, [loadEnquiries]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function updateStatus(id: string, status: EnquiryStatus) {
    setError("");
    setToast("");
    setUpdating(id);
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ id, status })
      });
      const result = (await response.json()) as { enquiry?: { id: string; status: EnquiryStatus }; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "The status could not be updated.");
      setEnquiries((cur) => cur.map((e) => (e.id === id ? { ...e, status: result.enquiry!.status } : e)));
      if (selected?.id === id) setSelected((cur) => (cur ? { ...cur, status: result.enquiry!.status } : null));
      setToast("Status updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The status could not be updated.");
    } finally {
      setUpdating("");
    }
  }

  async function saveNotes() {
    if (!selected) return;
    setError("");
    setToast("");
    setUpdating(selected.id);
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ id: selected.id, admin_notes: notesDraft })
      });
      const result = (await response.json()) as { enquiry?: { id: string; admin_notes: string | null }; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "Could not save notes.");
      setEnquiries((cur) =>
        cur.map((e) => (e.id === selected.id ? { ...e, admin_notes: result.enquiry!.admin_notes } : e))
      );
      setSelected((cur) => (cur ? { ...cur, admin_notes: result.enquiry!.admin_notes } : null));
      setToast("Internal notes saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save notes.");
    } finally {
      setUpdating("");
    }
  }

  async function deleteEnquiry(enquiry: Enquiry) {
    if (!window.confirm(`Delete enquiry from "${enquiry.full_name}"? This cannot be undone.`)) return;
    setError("");
    setToast("");
    try {
      const response = await fetch(`/api/admin/enquiries?id=${encodeURIComponent(enquiry.id)}`, {
        method: "DELETE",
        headers: { "X-Requested-With": "fetch" }
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not delete enquiry.");
      if (selected?.id === enquiry.id) setSelected(null);
      setToast("Enquiry deleted.");
      await loadEnquiries();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete enquiry.");
    }
  }

  async function retryEmail(enquiry: Enquiry) {
    setError("");
    setToast("");
    setRetryingId(enquiry.id);
    try {
      const response = await fetch(`/api/admin/enquiries/${encodeURIComponent(enquiry.id)}/retry-email`, {
        method: "POST",
        headers: { "X-Requested-With": "fetch" }
      });
      const result = (await response.json()) as {
        ok?: boolean;
        email_status?: "pending" | "sent" | "failed";
        email_attempts?: number;
        email_last_error?: string | null;
        error?: string;
      };
      setEnquiries((cur) =>
        cur.map((e) =>
          e.id === enquiry.id
            ? {
                ...e,
                email_status: result.email_status ?? e.email_status,
                email_attempts: result.email_attempts ?? e.email_attempts,
                email_last_error: result.email_last_error ?? null
              }
            : e
        )
      );
      if (selected?.id === enquiry.id) {
        setSelected((cur) =>
          cur
            ? {
                ...cur,
                email_status: result.email_status ?? cur.email_status,
                email_attempts: result.email_attempts ?? cur.email_attempts,
                email_last_error: result.email_last_error ?? null
              }
            : null
        );
      }
      if (!response.ok) throw new Error(result.error || "Retry failed.");
      setToast("Notification email sent.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Retry failed.");
    } finally {
      setRetryingId("");
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="dashboard-content">
      <section className="panel enquiries-panel">
        <div className="panel-head">
          <div>
            <p>CLIENT RELATIONSHIPS</p>
            <h3>Event enquiries</h3>
          </div>
          <span className="enquiry-count">{total} total</span>
        </div>

        <div className="enquiry-controls">
          <label className="enquiry-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, phone, event"
            />
          </label>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by enquiry status"
          >
            <option value="all">All statuses</option>
            {statuses.map((status) => (
              <option value={status} key={status}>
                {statusNames[status]}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p className="dashboard-error" role="alert">
            {error}
          </p>
        )}
        {toast && (
          <p className="form-notice" style={{ margin: "12px 20px" }} role="status">
            {toast}
          </p>
        )}

        {loading ? (
          <div className="skeleton-list">
            <div className="skeleton-row" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
        ) : enquiries.length === 0 ? (
          <p className="table-state">No enquiries match this view.</p>
        ) : (
          <>
            <div className="enquiries-table-wrap">
              <table className="enquiries-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Event</th>
                    <th>Date / guests</th>
                    <th>Email alert</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {enquiries.map((enquiry) => (
                    <tr key={enquiry.id}>
                      <td>
                        <b>{enquiry.full_name}</b>
                        <a href={`mailto:${encodeURIComponent(enquiry.email)}`}>{enquiry.email}</a>
                        <a href={`tel:${encodeURIComponent(enquiry.phone)}`}>{enquiry.phone}</a>
                      </td>
                      <td>
                        {enquiry.event_type}
                        <small>{enquiry.location || "Location not provided"}</small>
                      </td>
                      <td>
                        {enquiry.event_date || "Date flexible"}
                        <small>
                          {enquiry.expected_guests ? `${enquiry.expected_guests.toLocaleString()} guests` : "Not provided"}
                        </small>
                      </td>
                      <td>
                        <span className={`status email-status-${enquiry.email_status}`}>
                          {enquiry.email_status} ({enquiry.email_attempts})
                        </span>
                        {enquiry.email_status !== "sent" && (
                          <button
                            type="button"
                            className="plain-button"
                            style={{ marginTop: 6, padding: "4px 8px", fontSize: 9 }}
                            disabled={retryingId === enquiry.id}
                            onClick={() => void retryEmail(enquiry)}
                          >
                            <Mail size={11} /> {retryingId === enquiry.id ? "Sending..." : "Retry"}
                          </button>
                        )}
                      </td>
                      <td>
                        <select
                          className={`status-select status-${enquiry.status}`}
                          value={enquiry.status}
                          disabled={updating === enquiry.id}
                          onChange={(event) => {
                            if (isEnquiryStatus(event.target.value)) {
                              void updateStatus(enquiry.id, event.target.value);
                            }
                          }}
                          aria-label={`Update status for ${enquiry.full_name}`}
                        >
                          {statuses.map((status) => (
                            <option value={status} key={status}>
                              {statusNames[status]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="content-record-actions">
                          <button
                            type="button"
                            aria-label={`View details for ${enquiry.full_name}`}
                            onClick={() => {
                              setSelected(enquiry);
                              setNotesDraft(enquiry.admin_notes ?? "");
                            }}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete enquiry from ${enquiry.full_name}`}
                            onClick={() => void deleteEnquiry(enquiry)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="pagination-actions">
                <button className="plain-button" type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <button
                  className="plain-button"
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selected && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enquiry-detail-title"
          onClick={() => setSelected(null)}
        >
          <div className="admin-modal admin-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-head">
              <div>
                <p className="eyebrow dark" style={{ margin: 0 }}>
                  ENQUIRY DETAILS
                </p>
                <h3 id="enquiry-detail-title" style={{ margin: "4px 0 0" }}>
                  {selected.full_name}
                </h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close enquiry details">
                <X size={18} />
              </button>
            </div>

            <div className="enquiry-detail-grid">
              <div>
                <small>Email</small>
                <p>{selected.email}</p>
              </div>
              <div>
                <small>Phone</small>
                <p>{selected.phone}</p>
              </div>
              <div>
                <small>Event Type</small>
                <p>{selected.event_type}</p>
              </div>
              <div>
                <small>Event Date</small>
                <p>{selected.event_date || "Flexible"}</p>
              </div>
              <div>
                <small>Location</small>
                <p>{selected.location || "Not provided"}</p>
              </div>
              <div>
                <small>Guests / Budget</small>
                <p>
                  {selected.expected_guests ? `${selected.expected_guests.toLocaleString()} guests` : "N/A"} ·{" "}
                  {selected.estimated_budget_npr !== null
                    ? `NPR ${selected.estimated_budget_npr.toLocaleString()}`
                    : "N/A"}
                </p>
              </div>
            </div>

            <div style={{ margin: "14px 0" }}>
              <small style={{ color: "#777", textTransform: "uppercase", fontSize: 10 }}>Requirements</small>
              <p style={{ background: "#f7f3e9", padding: 12, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                {selected.requirements || "No additional requirements provided."}
              </p>
            </div>

            <div style={{ margin: "14px 0" }}>
              <small style={{ color: "#777", textTransform: "uppercase", fontSize: 10 }}>
                Email Notification ({selected.email_status}, {selected.email_attempts} attempts)
              </small>
              {selected.email_last_error && (
                <p style={{ color: "#a73535", fontSize: 11, margin: "4px 0" }}>{selected.email_last_error}</p>
              )}
              <button
                type="button"
                className="plain-button"
                disabled={retryingId === selected.id}
                onClick={() => void retryEmail(selected)}
                style={{ marginTop: 6 }}
              >
                <Mail size={13} /> {retryingId === selected.id ? "Sending..." : "Retry Notification Email"}
              </button>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 11, marginTop: 14 }}>
              Internal Admin Notes
              <textarea
                rows={4}
                maxLength={5000}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                style={{ border: "1px solid #d1d5db", padding: 10, fontSize: 13 }}
              />
            </label>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="plain-button"
                style={{ color: "#a73535", marginRight: "auto" }}
                onClick={() => void deleteEnquiry(selected)}
              >
                Delete Enquiry
              </button>
              <button type="button" className="plain-button" onClick={() => setSelected(null)}>
                Close
              </button>
              <button
                type="button"
                className="button navy"
                disabled={updating === selected.id}
                onClick={() => void saveNotes()}
              >
                {updating === selected.id ? "Saving..." : "Save Notes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
