import Link from "next/link";
import { ArrowUpRight, CalendarDays, CircleDollarSign, Ticket, Users } from "lucide-react";

export default function DashboardPage() {
  const stats = [
    ["Ticket revenue","NPR 284,500","+18.2%",CircleDollarSign],
    ["Tickets sold","1,248","+12.5%",Ticket],
    ["Upcoming events","6","+2",CalendarDays],
    ["Active customers","892","+8.4%",Users]
  ] as const;
  return <div className="dashboard-content"><section className="stats-grid">{stats.map(([label,value,change,Icon])=><article key={label}><div className="stat-icon"><Icon size={20}/></div><p>{label}</p><h2>{value}</h2><span>{change} <small>this month</small></span></article>)}</section><section className="dashboard-grid"><div className="panel sales-panel"><div className="panel-head"><div><p>PERFORMANCE</p><h3>Ticket sales</h3></div><select defaultValue="6"><option value="6">Last 6 months</option></select></div><div className="chart"><div className="chart-bars">{[42,68,54,82,72,96].map((h,i)=><div key={i}><span style={{height:`${h}%`}}/><small>{["Jul","Aug","Sep","Oct","Nov","Dec"][i]}</small></div>)}</div></div></div><div className="panel upcoming-panel"><div className="panel-head"><div><p>SCHEDULE</p><h3>Upcoming events</h3></div><Link href="/admin/dashboard/events">View all</Link></div><div className="event-list"><article><span>24<small>JAN</small></span><div><b>An Evening Under the Stars</b><p>Butwal · 6:30 PM</p></div><ArrowUpRight/></article><article><span>08<small>FEB</small></span><div><b>Corporate Leadership Summit</b><p>Kathmandu · 10:00 AM</p></div><ArrowUpRight/></article></div></div></section><section className="panel bookings-panel"><div className="panel-head"><div><p>RECENT ACTIVITY</p><h3>Latest bookings</h3></div><Link href="/admin/dashboard/bookings">View all</Link></div><table><thead><tr><th>Booking</th><th>Customer</th><th>Event</th><th>Amount</th><th>Status</th></tr></thead><tbody><tr><td>#REC-1042</td><td>Suman Sharma</td><td>Under the Stars</td><td>NPR 5,600</td><td><span className="status paid">Paid</span></td></tr><tr><td>#REC-1041</td><td>Priya Karki</td><td>Leadership Summit</td><td>NPR 3,000</td><td><span className="status pending">Pending</span></td></tr><tr><td>#REC-1040</td><td>Aarav Gurung</td><td>Under the Stars</td><td>NPR 1,500</td><td><span className="status paid">Paid</span></td></tr></tbody></table></section></div>;
}
