"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";

export default function ResetPasswordPage() {
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 12) {
      setError("Use a password with at least 12 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords don't match.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("The reset link may have expired. Request a new one and try again.");
        return;
      }
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the password.");
    } finally {
      setBusy(false);
    }
  }

  if (!getSupabaseConfig()) {
    return <main className="admin-login"><div className="reset-message"><h1>Setup required</h1><p>Configure Supabase before resetting an admin password.</p></div></main>;
  }

  return <main className="admin-login"><form onSubmit={updatePassword}>
    <p className="eyebrow dark">ADMINISTRATION</p><h1>Set a new password.</h1>
    <label>New password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} /></label>
    <label>Confirm password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button navy full" type="submit" disabled={busy}>{busy ? "Updating..." : "Update password"}</button>
  </form></main>;
}
