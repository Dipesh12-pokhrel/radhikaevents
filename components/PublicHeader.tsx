"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export default function PublicHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="public-header">
      <Link className="brand" href="/" aria-label="Radhika Events home">
        <Image className="brand-logo" src="/radhika-logo.png" alt="Radhika Events & Co." width={64} height={72} priority />
      </Link>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X /> : <Menu />}</button>
      <nav className={open ? "open" : ""}>
        <Link href="/about" onClick={() => setOpen(false)}>About</Link>
        <Link href="/services" onClick={() => setOpen(false)}>Services</Link>
        <Link href="/gallery" onClick={() => setOpen(false)}>Gallery</Link>
        <Link href="/events" onClick={() => setOpen(false)}>Events</Link>
        <Link href="/partners" onClick={() => setOpen(false)}>Partners</Link>
        <Link className="nav-contact" href="/contact" onClick={() => setOpen(false)}>Plan an Event</Link>
      </nav>
    </header>
  );
}
