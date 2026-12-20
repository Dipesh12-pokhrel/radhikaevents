import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { CalendarDays, Download, Ticket } from "lucide-react";

export default function AccountPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">CUSTOMER DASHBOARD</p><h1>My <em>Bookings</em></h1></section><section className="account-page section"><aside><b>Dipesh Pokhrel</b><p>dipesh@example.com</p><nav><a className="active">My Tickets</a><a>Profile</a><a>Payment History</a><a>Refund Requests</a></nav></aside><div className="booking-list"><article><span className="ticket-icon"><Ticket /></span><div><p>BOOKING #REC-2027-00142</p><h3>An Evening Under the Stars</h3><span><CalendarDays size={15} /> 24 Jan 2027 · Butwal</span></div><button><Download size={16} /> Download</button></article></div></section></main><PublicFooter /></>;
}
