"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { adminFetch } from "@/lib/security/admin-fetch";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (newPassword.length < 14 || newPassword.length > 128) {
      setError("New password must be between 14 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = (await res.json()) as { ok?: boolean; mfaVerified?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to update password.");
        return;
      }
      router.replace(data.mfaVerified ? "/admin/dashboard" : "/admin/mfa");
      router.refresh();
    } catch {
      setError("Unable to update password right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login">
      <form method="post" onSubmit={handleSubmit}>
        <p className="eyebrow dark">SECURITY REQUIREMENT</p>
        <h1>Update your password.</h1>
        <p style={{ fontSize: 12, color: "#666", lineHeight: 1.6, marginBottom: 18 }}>
          You must set a new unique passphrase (14+ characters) before accessing the dashboard.
        </p>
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
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button navy full" type="submit" disabled={busy}>
          <KeyRound size={15} /> {busy ? "Updating..." : "Save Password & Continue"}
        </button>
      </form>
    </main>
  );
}
