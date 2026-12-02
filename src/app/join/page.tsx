"use client";

import Link from "next/link";
import { ArrowLeft, Link2, Target } from "lucide-react";
import { useState } from "react";

export default function JoinPage() {
  const [url, setUrl] = useState("");

  return (
    <main className="workflow-page">
      <nav className="workflow-nav"><Link href="/" className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link><Link href="/" className="back-link"><ArrowLeft size={15} /> Home</Link></nav>
      <section className="join-landing">
        <div className="success-mark"><Link2 size={26} /></div>
        <span className="panel-kicker">PRIVATE INVITE</span>
        <h1>Open your goal invitation.</h1>
        <p>Use the full CAM2 link shared by the person who created the goal.</p>
        <form onSubmit={(event) => { event.preventDefault(); const token = url.trim().split("/join/")[1]?.split(/[?#]/)[0]; if (token) window.location.href = `/join/${token}`; }} className="join-form"><input name="url" value={url} onChange={(event) => setUrl(event.target.value)} required placeholder="Paste your invitation link" /><button type="submit">Open invite</button></form>
      </section>
    </main>
  );
}
