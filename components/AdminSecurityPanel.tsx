"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, ShieldAlert } from "lucide-react";
import { adminFetch } from "@/lib/security/admin-fetch";

type SessionItem = {
  id: string;
  user_agent_summary: string | null;
  created_at: string;
  last_active_at: string;
  expires_at: string;
};

type AuditItem = {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  created_at: string;
};

export default function AdminSecurityPanel() {
  const router = useRouter();
  const [currentSessionId, setCurrentSessionId] = useState("");
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  async function loadSecurityData() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings/security");
      if (res.ok) {
        const data = (await res.json()) as {
          currentSessionId?: string;
          activeSessions?: SessionItem[];
          auditLogs?: AuditItem[];
        };
        setCurrentSessionId(data.currentSessionId ?? "");
        setSessions(data.activeSessions ?? []);
        setAuditLogs(data.auditLogs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSecurityData();
  }, []);

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setToast("");
    if (newPassword.length < 14 || newPassword.length > 128) {
      setError("New password must be between 14 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast("Password updated and all other sessions signed out.");
      await loadSecurityData();
    } catch {
      setError("Unable to update password right now.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutAllDevices() {
    if (!window.confirm("Sign out all devices including this session?")) return;
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch("/api/admin/settings/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sign_out_all" })
      });
      if (!res.ok) throw new Error("Could not revoke sessions.");
      router.replace("/admin/login");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out all devices.");
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 20, display: "grid", gap: 18 }}>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {toast && (
        <p className="form-notice" role="status">
          {toast}
        </p>
      )}

      <div className="content-manager-layout">
        <form className="panel content-edit-form" method="post" onSubmit={changePassword}>
          <div className="panel-head">
            <div>
              <p>CREDENTIALS</p>
              <h3>Change Password</h3>
            </div>
          </div>
          <div className="content-form-fields">
            <label>
              Current password
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </label>
            <label>
              New password (min 14 chars)
              <input
                type="password"
                autoComplete="new-password"
                minLength={14}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </label>
            <label>
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                minLength={14}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </label>
          </div>
          <div className="content-form-actions">
            <button className="button navy" type="submit" disabled={busy}>
              <KeyRound size={14} /> {busy ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>

        <section className="panel">
          <div className="panel-head">
            <div>
              <p>ACTIVE SESSIONS</p>
              <h3>{sessions.length} active</h3>
            </div>
            <button
              className="plain-button"
              style={{ color: "#a73535" }}
              type="button"
              disabled={busy}
              onClick={() => void signOutAllDevices()}
            >
              <LogOut size={13} /> Sign out all devices
            </button>
          </div>
          {loading ? (
            <div className="skeleton-list">
              <div className="skeleton-row" />
            </div>
          ) : (
            <div className="content-records">
              {sessions.map((s) => (
                <article className="content-record" style={{ gridTemplateColumns: "1fr" }} key={s.id}>
                  <div className="content-record-info">
                    <b>
                      {s.id === currentSessionId ? "Current Session · " : ""}
                      {s.user_agent_summary || "Browser session"}
                    </b>
                    <small>
                      Last active: {new Date(s.last_active_at).toLocaleString()} · Expires:{" "}
                      {new Date(s.expires_at).toLocaleString()}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel bookings-panel">
        <div className="panel-head">
          <div>
            <p>AUDIT TRAIL</p>
            <h3>Recent Security &amp; Admin Events</h3>
          </div>
          <ShieldAlert size={18} color="#8d7433" />
        </div>
        {loading ? (
          <div className="skeleton-list">
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
        ) : auditLogs.length === 0 ? (
          <div className="table-state">No audit events recorded yet.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Entity</th>
                <th>Target</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{log.action}</td>
                  <td>{log.entity}</td>
                  <td>{log.entity_id || "—"}</td>
                  <td>{new Date(log.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
