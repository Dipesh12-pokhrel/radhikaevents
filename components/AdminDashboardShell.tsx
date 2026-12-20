"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, FileImage, FileText, Handshake, Home, Info, LayoutDashboard, LogOut, MessageSquareQuote, Sparkles } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useState } from "react";

const items = [
  ["Dashboard", "/admin/dashboard", LayoutDashboard],
  ["Homepage", "/admin/dashboard/homepage", Home],
  ["About Us", "/admin/dashboard/about", Info],
  ["Services", "/admin/dashboard/services", Sparkles],
  ["Gallery", "/admin/dashboard/gallery", FileImage],
  ["Events", "/admin/dashboard/events", CalendarDays],
  ["Partners", "/admin/dashboard/partners", Handshake],
  ["Testimonials", "/admin/dashboard/testimonials", MessageSquareQuote],
  ["Enquiries", "/admin/dashboard/enquiries", FileText]
] as const;

export default function AdminDashboardShell({ children, email, role }: { children: React.ReactNode; email: string; role: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [logoutError, setLogoutError] = useState("");
  const visibleItems = items.filter(([label]) => {
    if (role === "super_admin") return true;
    if (role === "editor") return label !== "Enquiries";
    if (role === "event_manager") return label === "Dashboard" || label === "Events";
    if (role === "enquiry_manager") return label === "Dashboard" || label === "Enquiries";
    return label === "Dashboard";
  });

  async function signOut() {
    setLogoutError("");
    const { error } = await createSupabaseBrowserClient().auth.signOut();
    if (error) {
      setLogoutError("Unable to sign out. Please try again.");
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  return <div className="dashboard-shell">
    <aside className="dashboard-sidebar">
      <Link className="brand admin-brand" href="/admin/dashboard"><Image src="/radhika-logo.png" alt="" width={48} height={56} /><span>RADHIKA<small>EVENTS &amp; CO.</small></span></Link>
      <nav>{visibleItems.map(([label, href, Icon]) => <Link className={pathname === href ? "active" : ""} href={href} key={label}><Icon size={18} /><span>{label}</span><ChevronRight size={14} /></Link>)}</nav>
      <div className="admin-logout-wrap">{logoutError && <p role="alert">{logoutError}</p>}<button className="admin-logout" type="button" onClick={signOut}><LogOut size={18} />Logout</button></div>
    </aside>
    <main className="dashboard-main">
      <header className="dashboard-top"><div><small>RADHIKA EVENTS &amp; CO.</small><h1>Welcome back.</h1></div><div className="top-actions"><div className="admin-email">{email}</div><div className="avatar">{email.charAt(0).toUpperCase()}</div></div></header>
      {children}
    </main>
  </div>;
}
