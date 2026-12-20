"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Script from "next/script";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { adminFetch } from "@/lib/security/admin-fetch";

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export default function AdminLoginPage() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const router = useRouter();
  const configured = Boolean(getSupabaseConfig());

  useEffect(() => {
    setHydrated(true);
    const reason = new URLSearchParams(window.location.search).get("error");
    if (reason === "unauthorized") setNotice("Sign in with an authorized administrator account.");
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const formData = new FormData(event.currentTarget);
      const password = String(formData.get("password") ?? "");
      const website = String(formData.get("website") ?? "");
      const turnstileToken = String(formData.get("cf-turnstile-response") ?? "");

      const response = await adminFetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(website ? { website } : {}),
          ...(turnstileToken ? { turnstileToken } : {})
        })
      });

      const result = (await response.json()) as {
        ok?: boolean;
        mustChangePassword?: boolean;
        mfaVerified?: boolean;
        error?: string;
      };

      if (!response.ok || !result.ok) {
        setError(result.error || "Invalid email or password.");
        return;
      }

      if (result.mustChangePassword) {
        router.replace("/admin/change-password");
      } else if (!result.mfaVerified) {
        router.replace("/admin/mfa");
      } else {
        router.replace("/admin/dashboard");
      }
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {turnstileSiteKey && (
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      )}
      <main className="admin-login">
        <div className="login-brand">
          <Image src="/radhika-logo.png" alt="Radhika Events & Co." width={112} height={126} />
        </div>
        <form method="post" onSubmit={signIn}>
          <p className="eyebrow dark">ADMINISTRATION</p>
          <h1>Welcome back.</h1>
          {!configured && (
            <p className="form-error" role="alert">
              Admin access is not configured. Add the Supabase URL and publishable key, then run the database setup.
            </p>
          )}
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Password
            <div className="password-field">
              <input type={show ? "text" : "password"} name="password" autoComplete="current-password" required />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? "Hide password" : "Show password"}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          <label className="honeypot" aria-hidden="true">
            Leave this field empty
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          {turnstileSiteKey && <div className="cf-turnstile" data-sitekey={turnstileSiteKey} style={{ marginBottom: 14 }} />}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="form-notice" role="status">
              {notice}
            </p>
          )}
          <button className="button navy full" type="submit" disabled={!configured || !hydrated || busy}>
            {busy ? (
              "Signing in..."
            ) : (
              <>
                <LockKeyhole size={16} /> Sign in
              </>
            )}
          </button>
        </form>
      </main>
    </>
  );
}
