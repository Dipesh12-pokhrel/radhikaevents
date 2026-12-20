export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const title = section.split("-").map((p)=>p[0].toUpperCase()+p.slice(1)).join(" ");
  return <div className="dashboard-content"><div className="panel section-panel"><div className="panel-head"><div><p>ADMINISTRATION</p><h3>{title}</h3></div><button className="button navy small">+ Add New</button></div><div className="empty-table"><div className="empty-icon">R</div><h3>{title} management</h3><p>This workspace is ready for data managed through the CMS and Supabase database.</p><button className="button gold">Create first entry</button></div></div></div>;
}
