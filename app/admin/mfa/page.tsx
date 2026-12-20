"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

type Factor = {
  id: string;
  friendlyName: string;
  createdAt: string;
};

export default function AdminMfaPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [enrolled, setEnrolled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/auth/mfa")
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/admin?error=unauthorized");
          return;
        }
        const data = (await res.json()) as {
          mfaVerified?: boolean;
          mfaEnrolled?: boolean;
          factors?: Factor[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Could not load MFA status.");
        if (!active) return;

        if (data.mfaVerified) {
          router.replace("/admin/dashboard");
          return;
        }

        if (data.mfaEnrolled && data.factors?.length) {
          setEnrolled(true);
          setFactorId(data.factors[0].id);
        } else {
          // Start TOTP enrollment for super_admin on first login.
          const enrollRes = await fetch("/api/admin/auth/mfa", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Requested-With": "fetch"
            },
            body: JSON.stringify({ action: "enroll" })
          });
          const enrollData = (await enrollRes.json()) as {
            factorId?: string;
            qrCode?: string;
            secret?: string;
            error?: string;
          };
          if (!enrollRes.ok || !enrollData.factorId) {
            throw new Error(enrollData.error || "Could not initialize authenticator setup.");
          }
          if (!active) return;
          setFactorId(enrollData.factorId);
          setQrCode(enrollData.qrCode ?? "");
          setSecret(enrollData.secret ?? "");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load MFA.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/mfa", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch"
        },
        body: JSON.stringify({ action: "verify", factorId, code })
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setError(result.error || "Invalid verification code.");
        return;
      }
      router.replace("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Unable to verify code right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login">
      <form onSubmit={verifyCode}>
        <p className="eyebrow dark">TWO-FACTOR AUTHENTICATION</p>
        <h1>{enrolled ? "Verify your identity." : "Set up authenticator."}</h1>

        {loading ? (
          <p className="table-state">Preparing security check…</p>
        ) : (
          <>
            {!enrolled && qrCode && (
              <div style={{ marginBottom: 20 }}>
                <p style={{ fontSize: 12, color: "#555", lineHeight: 1.6, marginBottom: 12 }}>
                  Scan this QR code with Google Authenticator, 1Password, or Authy, then enter the 6-digit code below.
                </p>
                {/* Supabase returns an inline SVG data URI for TOTP QR enrollment */}
                <img
                  src={qrCode}
                  alt="Authenticator QR code"
                  width={180}
                  height={180}
                  style={{ display: "block", margin: "0 auto 12px", border: "1px solid #eee", padding: 8 }}
                />
                {secret && (
                  <p style={{ fontSize: 11, color: "#666", wordBreak: "break-all", textAlign: "center" }}>
                    Manual key: <code>{secret}</code>
                  </p>
                )}
              </div>
            )}

            <label>
              6-digit authenticator code
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <button className="button navy full" type="submit" disabled={busy || !factorId}>
              {busy ? (
                "Verifying..."
              ) : (
                <>
                  <ShieldCheck size={16} /> Verify &amp; Continue
                </>
              )}
            </button>
          </>
        )}
      </form>
    </main>
  );
}
