"use client";

import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useState } from "react";

export default function TicketPage() {
  const [qty, setQty] = useState(1);
  const [ticket, setTicket] = useState("Early Bird");
  const price = ticket === "VIP" ? 2800 : ticket === "General Admission" ? 1500 : 900;
  return <><PublicHeader /><main className="inner-page ticket-page"><section className="ticket-heading"><p className="eyebrow">TICKET BOOKING</p><h1>An Evening <em>Under the Stars</em></h1></section><section className="checkout-layout section"><div className="ticket-options">
    {[["Early Bird","900","Limited release"],["General Admission","1,500","Standing area"],["VIP","2,800","Premium seating"]].map(([name,cost,note]) => <button className={`ticket-option ${ticket===name?"selected":""}`} onClick={() => setTicket(name)} key={name}><span><b>{name}</b><small>{note}</small></span><strong>NPR {cost}</strong></button>)}
  </div><aside className="booking-summary"><p className="eyebrow dark">YOUR ORDER</p><h3>{ticket}</h3><div className="qty-control"><button onClick={() => setQty(Math.max(1,qty-1))}><Minus /></button><b>{qty}</b><button onClick={() => setQty(qty+1)}><Plus /></button></div><div className="summary-line"><span>Subtotal</span><b>NPR {(price*qty).toLocaleString()}</b></div><div className="summary-line"><span>Service charge</span><b>NPR 0</b></div><div className="summary-total"><span>Total</span><b>NPR {(price*qty).toLocaleString()}</b></div><Link className="button gold full" href="/account"><ShoppingBag size={17} /> Continue to Checkout</Link></aside></section></main><PublicFooter /></>;
}
