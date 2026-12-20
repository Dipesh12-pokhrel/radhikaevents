import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  generateSignedCsrfToken,
  getCsrfCookieName,
  verifySignedCsrfToken
} from "@/lib/security/csrf";

export async function GET() {
  const cookieStore = await cookies();
  const cookieName = getCsrfCookieName();
  const existing = cookieStore.get(cookieName)?.value;

  const token = (await verifySignedCsrfToken(existing))
    ? (existing as string)
    : await generateSignedCsrfToken();
  const isProd = process.env.NODE_ENV === "production";

  const response = NextResponse.json({ csrfToken: token });
  response.cookies.set(cookieName, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/"
  });
  return response;
}
