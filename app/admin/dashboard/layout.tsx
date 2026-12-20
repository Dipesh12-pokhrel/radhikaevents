"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bell, CalendarDays, ChevronRight, CircleDollarSign, Contact, FileText, LayoutDashboard, LogOut, Palette, QrCode, Settings, Ticket, Users } from "lucide-react";

const items = [
  ["Dashboard","/admin/dashboard",LayoutDashboard],
  ["Website Content","/admin/dashboard/content",Palette],
  ["Events","/admin/dashboard/events",CalendarDays],
  ["Ticket Management","/admin/dashboard/tickets",Ticket],
  ["Ticket Scanner","/admin/dashboard/ticket-scanner",QrCode],
  ["Bookings","/admin/dashboard/bookings",Contact],
  ["Payments","/admin/dashboard/payments",CircleDollarSign],
  ["Enquiries","/admin/dashboard/enquiries",FileText],
  ["Customers","/admin/dashboard/customers",Users],
  ["Reports","/admin/dashboard/reports",BarChart3],
  ["Settings","/admin/dashboard/settings",Settings]
] as const;

export default function DashboardLayout({children}:{children:React.ReactNode}) {
  const pathname = usePathname();
  return <div className="dashboard-shell"><aside className="dashboard-sidebar"><Link className="brand admin-brand" href="/admin/dashboard"><span>RADHIKA</span><small>EVENTS &amp; CO.</small></Link><nav>{items.map(([label,href,Icon])=> <Link className={pathname===href?"active":""} href={href} key={label}><Icon size={18}/><span>{label}</span><ChevronRight size={14}/></Link>)}</nav><Link className="admin-logout" href="/admin"><LogOut size={18}/>Logout</Link></aside><main className="dashboard-main"><header className="dashboard-top"><div><small>MONDAY, 21 DECEMBER</small><h1>Good morning, Radhika.</h1></div><div className="top-actions"><button aria-label="Notifications"><Bell/><b>3</b></button><div className="avatar">R</div></div></header>{children}</main></div>;
}
