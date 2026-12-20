"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

export default function AdminLogin() {
  const [show, setShow] = useState(false);
  const router = useRouter();
  return <main className="admin-login"><div className="login-brand"><span>RADHIKA</span><small>EVENTS &amp; CO.</small></div><form onSubmit={(e)=>{e.preventDefault();router.push("/admin/dashboard");}}><p className="eyebrow dark">ADMINISTRATION</p><h1>Welcome back.</h1><label>Email address<input type="email" placeholder="admin@radhikaevent.com" required /></label><label>Password<div className="password-field"><input type={show?"text":"password"} placeholder="Enter password" required /><button type="button" onClick={()=>setShow(!show)} aria-label="Show password">{show?<EyeOff/>:<Eye/>}</button></div></label><div className="login-options"><a href="#">Forgot password?</a></div><button className="button navy full" type="submit"><LockKeyhole size={16}/> Sign in</button></form></main>;
}
