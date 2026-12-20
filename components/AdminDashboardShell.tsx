"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  FileImage,
  FileText,
  FolderKanban,
  Handshake,
  Home,
  Info,
  LayoutDashboard,
  LogOut,
  MessageSquareQuote,
  Settings,
  Sparkles
} from "lucide-react";
import { useState } from "react";
import { adminFetch } from "@/lib/security/admin-fetch";

const items = [
  ["Dashboard", "/admin/dashboard", LayoutDashboard],
  ["Photo Gallery", "/admin/dashboard/gallery", FileImage],
  ["Categories", "/admin/dashboard/categories", FolderKanban],
  ["Enquiries", "/admin/dashboard/enquiries", FileText],
  ["Homepage", "/admin/dashboard/homepage", Home],
  ["About Us", "/admin/dashboard/about", Info],
  ["Services", "/admin/dashboard/services", Sparkles],
  ["Events", "/admin/dashboard/events", CalendarDays],
  ["Partners", "/admin/dashboard/partners", Handshake],
  ["Testimonials", "/admin/dashboard/testimonials", MessageSquareQuote],
  ["Settings", "/admin/dashboard/settings", Settings]
] as const;

export default function AdminDashboardShell({
  children,
  email,
  role
}: {
  children: React.ReactNode;
  email: string;
  role: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [logoutError, setLogoutError] = useState("");
  const visibleItems = role === "super_admin" ? items : [];

  async function signOut() {
    setLogoutError("");
    try {
      const response = await adminFetch("/api/admin/auth/logout", {
        method: "POST"
      });
      if (!response.ok) {
        setLogoutError("Unable to sign out. Please try again.");
        return;
      }
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setLogoutError("Unable to sign out. Please try again.");
    }
  }

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <Link className="brand admin-brand" href="/admin/dashboard">
          <Image src="/radhika-logo.png" alt="" width={48} height={56} />
          <span>
            RADHIKA<small>EVENTS &amp; CO.</small>
          </span>
        </Link>
        <nav>
          {visibleItems.map(([label, href, Icon]) => (
            <Link className={pathname === href ? "active" : ""} href={href} key={label}>
              <Icon size={18} />
              <span>{label}</span>
              <ChevronRight size={14} />
            </Link>
          ))}
        </nav>
        <div className="admin-logout-wrap">
          {logoutError && <p role="alert">{logoutError}</p>}
          <button className="admin-logout" type="button" onClick={signOut}>
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>
      <main className="dashboard-main">
        <header className="dashboard-top">
          <div>
            <small>RADHIKA EVENTS &amp; CO.</small>
            <h1>Welcome back.</h1>
          </div>
          <div className="top-actions">
            <div className="admin-email">{email}</div>
            <div className="avatar">{email.charAt(0).toUpperCase()}</div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
