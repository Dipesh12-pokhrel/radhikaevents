"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";

export default function AdminLogin() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const router = useRouter();
  const configured = Boolean(getSupabaseConfig());

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("error");
    if (reason === "unauthorized") setNotice("Sign in with an account that has an administrator role.");
    if (reason === "auth-callback") setError("That authentication link is invalid or has expired. Request a new one.");
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: String(new FormData(event.currentTarget).get("password") ?? "")
      });

      if (signInError) {
        setError("Sign-in failed. Check your email and password.");
        return;
      }

      const { data: admin, error: roleError } = await supabase
        .from("admin_users")
        .select("role")
        .maybeSingle();

      if (roleError || !admin) {
        await supabase.auth.signOut();
        setError("This account is not authorized for the administration dashboard.");
        return;
      }

      router.replace("/admin/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in right now.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordReset() {
    setError("");
    setNotice("");
    if (!email) {
      setError("Enter your admin email address first.");
      return;
    }
    if (!configured) {
      setError("Admin authentication has not been configured yet.");
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/admin/reset-password`
      });
      if (resetError) {
        setError("We couldn't send a password reset email. Please contact the administrator.");
        return;
      }
      setNotice("If this address belongs to an admin account, a password reset link has been sent.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to request a password reset.");
    }
  }

  return (
    <main className="admin-login">
      <div className="login-brand"><Image src="/radhika-logo.png" alt="Radhika Events & Co." width={112} height={126} /></div>
      <form onSubmit={signIn}>
        <p className="eyebrow dark">ADMINISTRATION</p>
        <h1>Welcome back.</h1>
        {!configured && <p className="form-error" role="alert">Admin access is not configured. Add the Supabase URL and publishable key, then run the database setup.</p>}
        <label>Email address<input type="email" name="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>Password<div className="password-field"><input type={show ? "text" : "password"} name="password" autoComplete="current-password" required /><button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff /> : <Eye />}</button></div></label>
        <div className="login-options"><button type="button" onClick={sendPasswordReset}>Forgot password?</button></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice" role="status">{notice}</p>}
        <button className="button navy full" type="submit" disabled={!configured || busy}>{busy ? "Signing in..." : <><LockKeyhole size={16} /> Sign in</>}</button>
      </form>
    </main>
  );
}
