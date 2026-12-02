"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Clock3, Copy, DoorOpen, Plus, Target, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

/** Soft two-note chime so the organizer notices even if the tab is in the background. */
function playJoinChime() {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [660, 880].forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + index * 0.16;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.55);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch { /* audio not available */ }
}

function InviteReady({ inviteUrl, token, roomId }: { inviteUrl: string; token: string; roomId: string }) {
  const [partner, setPartner] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (partner) return;
    let stopped = false;
    async function check() {
      try {
        const response = await fetch(`/api/goals/${token}`, { cache: "no-store" });
        const body = await response.json();
        if (!stopped && response.ok && body.goal?.status !== "CREATED" && body.goal?.partner_name) setPartner(body.goal.partner_name);
      } catch { /* retry on next tick */ }
    }
    const first = window.setTimeout(check, 0);
    const timer = window.setInterval(check, 2500);
    return () => { stopped = true; window.clearTimeout(first); window.clearInterval(timer); };
  }, [token, partner]);

  useEffect(() => {
    if (!partner) return;
    const previousTitle = document.title;
    document.title = `${partner} joined — enter the room!`;
    playJoinChime();
    return () => { document.title = previousTitle; };
  }, [partner]);

  function copy() {
    void navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  if (partner) {
    return (
      <main className="workflow-page">
        <nav className="workflow-nav"><span className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></span></nav>
        <section className="success-card joined-card" role="alert" aria-live="assertive">
          <div className="joined-confetti" aria-hidden>
            {Array.from({ length: 24 }, (_, index) => <i key={index} style={{ "--a": `${index * 15}deg`, "--d": `${90 + (index % 4) * 30}px`, "--delay": `${200 + (index % 6) * 60}ms`, "--h": `${(index * 61) % 360}` } as React.CSSProperties} />)}
          </div>
          <div className="joined-avatar"><span>{partner.trim()[0]?.toUpperCase() ?? "?"}</span><i /><i /></div>
          <span className="panel-kicker joined-kicker">PARTNER JOINED</span>
          <h1>{partner} is in.</h1>
          <p>They accepted your goal. <strong>Go to the room now</strong> — they are waiting for you.</p>
          <div className="joined-meta"><span><Clock3 size={13} /> Session clock is running</span><span><Check size={13} /> Privacy rules accepted</span></div>
          <Link className="primary-button workflow-button enter-room" href={`/room/${roomId}`}><DoorOpen size={19} /> Enter the room <ArrowRight size={17} /></Link>
        </section>
      </main>
    );
  }

  return (
    <main className="workflow-page">
      <nav className="workflow-nav"><Link href="/" className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link><Link href="/" className="back-link"><ArrowLeft size={15} /> Home</Link></nav>
      <section className="success-card invite-ready">
        <div className="success-mark"><Target size={28} /></div>
        <span className="panel-kicker">GOAL CREATED</span>
        <h1>Your private invite is ready.</h1>
        <p>Share this link only with the person you want to work with.</p>
        <div className="invite-box"><span>{inviteUrl}</span><button type="button" onClick={copy}>{copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy link</>}</button></div>
        <ol className="ready-steps" role="status" aria-live="polite">
          <li className="done"><i><Check size={14} strokeWidth={3} /></i><span>Invite link created</span></li>
          <li className="active"><i /><span>Waiting for your partner to accept</span><small>we&apos;ll tell you when they join</small></li>
          <li><i /><span>You both enter the room</span></li>
        </ol>
        <Link className="secondary-button workflow-button early-room" href={`/room/${roomId}`}><DoorOpen size={18} /> Open the room early</Link>
      </section>
    </main>
  );
}

export default function CreateGoalPage() {
  const [displayName, setDisplayName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [demoReward, setDemoReward] = useState("");
  const [duration, setDuration] = useState(60);
  const [conditions, setConditions] = useState("");
  const [discordLink, setDiscordLink] = useState("");
  const [requests, setRequests] = useState([{ title: "", minutes: 10 }]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<{ inviteUrl: string; token: string; roomId: string } | null>(null);

  function updateRequest(index: number, patch: Partial<{ title: string; minutes: number }>) {
    setRequests((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  const plannedMinutes = requests.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0);
  const overBudget = plannedMinutes > duration;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorName: displayName,
          title,
          description,
          demoReward,
          durationMinutes: duration,
          conditions,
          discordLink,
          requests: requests.map((item) => ({ title: item.title, minutes: item.minutes })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create the goal.");

      const inviteUrl = `${window.location.origin}/join/${data.invite_token}`;
      localStorage.setItem("cam2_identity", data.creatorIdentity);
      localStorage.setItem("cam2_name", displayName);
      setCreated({ inviteUrl, token: data.invite_token, roomId: data.room_id });
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Could not create the goal.");
    } finally {
      setLoading(false);
    }
  }

  if (created) return <InviteReady inviteUrl={created.inviteUrl} token={created.token} roomId={created.roomId} />;

  return (
    <main className="workflow-page">
      <nav className="workflow-nav"><Link href="/" className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link><Link href="/" className="back-link"><ArrowLeft size={15} /> Home</Link></nav>
      <form className="goal-form" onSubmit={submit}>
        <header>
          <span className="panel-kicker">NEW SESSION</span>
          <h1>Create a goal</h1>
          <p>Set a clear target and invite one person to finish it with you.</p>
        </header>

        <div className="form-grid">
          <label>Display name<input required maxLength={40} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How you will appear" /></label>
          <label>Maximum duration<select value={duration} onChange={(event) => setDuration(Number(event.target.value))}><option value={30}>30 minutes</option><option value={60}>60 minutes</option><option value={90}>90 minutes</option><option value={120}>2 hours</option></select></label>
          <label className="full-field">Goal title<input required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Launch the campaign assets" /></label>
          <label className="full-field">Description<textarea required maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the outcome you want to achieve" /></label>
          <label>Demo reward<input maxLength={100} value={demoReward} onChange={(event) => setDemoReward(event.target.value)} placeholder="e.g. 500 points" /></label>
          <label>Discord URL <span>(optional)</span><input type="url" value={discordLink} onChange={(event) => setDiscordLink(event.target.value)} placeholder="https://discord.gg/..." /></label>
          <label className="full-field">Additional conditions<textarea maxLength={1000} value={conditions} onChange={(event) => setConditions(event.target.value)} placeholder="Rules, boundaries, or acceptance criteria" /></label>
        </div>

        <section className="request-builder">
          <div className="request-builder-head"><div><span className="panel-kicker">TASKS</span><h2>Break it into timed steps</h2></div><button type="button" className="icon-button" aria-label="Add task" onClick={() => setRequests((current) => [...current, { title: "", minutes: 10 }])}><Plus size={18} /></button></div>
          {requests.map((request, index) => (
            <div className="request-input with-time" key={index}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <input required maxLength={160} value={request.title} onChange={(event) => updateRequest(index, { title: event.target.value })} placeholder="Write a clear task" />
              <label className="minutes-field" aria-label={`Minutes for task ${index + 1}`}>
                <input type="number" inputMode="numeric" min={1} max={240} value={request.minutes} onChange={(event) => updateRequest(index, { minutes: Math.min(240, Math.max(1, Number(event.target.value) || 1)) })} />
                <em>min</em>
              </label>
              {requests.length > 1 ? <button type="button" aria-label="Remove task" onClick={() => setRequests((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button> : <i />}
            </div>
          ))}
          <div className={`time-budget${overBudget ? " over" : ""}`}>
            <span>Planned time</span>
            <strong>{plannedMinutes} / {duration} min</strong>
            {overBudget && <em>Tasks exceed the session time — you can extend it later.</em>}
          </div>
        </section>

        {error && <div className="form-error">{error}</div>}
        <button className="primary-button workflow-button" type="submit" disabled={loading}>{loading ? "Creating..." : "Create private goal"}<ArrowRight size={17} /></button>
      </form>
    </main>
  );
}
