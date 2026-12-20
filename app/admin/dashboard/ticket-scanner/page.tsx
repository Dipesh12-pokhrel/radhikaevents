"use client";

import { useState } from "react";
import { Camera, CheckCircle2, Search } from "lucide-react";

export default function TicketScannerPage() {
  const [code,setCode]=useState("");
  const [result,setResult]=useState(false);
  return <div className="dashboard-content"><div className="scanner-layout"><section className="scanner-camera"><div className="camera-frame"><Camera size={34}/><p>Point camera at ticket QR</p></div><button className="button navy full">Open Camera Scanner</button></section><section className="panel scanner-result"><p className="eyebrow dark">MANUAL SEARCH</p><div className="manual-search"><input value={code} onChange={e=>setCode(e.target.value)} placeholder="Ticket number or booking reference"/><button onClick={()=>setResult(true)}><Search/></button></div>{result&&<div className="valid-result"><CheckCircle2/><div><b>Valid ticket</b><p>An Evening Under the Stars · VIP · 24 Jan 2027</p><small>ADMIT ONE · REC-1042-01</small></div></div>}{result&&<button className="button gold full">Confirm Check-in</button>}</section></div></div>;
}
