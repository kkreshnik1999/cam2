"use client";

import Link from "next/link";
import { ArrowLeft, Ban, Check, Clock3, EyeOff, ListChecks, Lock, ShieldCheck, Target, Trophy, VideoOff, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface GoalDetails {
  goal: { title: string; description: string; demo_reward: string; duration_minutes: number; conditions: string | null; creator_name: string; status: string };
  requests: Array<{ id: string; title: string; status: string; duration_minutes: number }>;
}

const RULES = [
  { icon: VideoOff, tone: "green", title: "Not recorded", text: "CAM2 does not record or store your video or audio." },
  { icon: Ban, tone: "rose", title: "No capturing", text: "Neither side may record, screenshot, or screen-capture the session." },
  { icon: EyeOff, tone: "violet", title: "No sharing", text: "Keep the invite link and everything said in the session between you two." },
  { icon: Lock, tone: "amber", title: "Stay until the end", text: "Once you accept you can't cancel or leave. Only the organizer can end it early." },
] as const;

function prizeLabel(reward: string) {
  const text = reward?.trim();
  return !text || text === "No reward specified" ? "Goal achieved" : text;
}

export default function JoinInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [details, setDetails] = useState<GoalDetails | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    fetch(`/api/goals/${params.token}`)
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => { if (!response.ok) throw new Error(data.error); setDetails(data); })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Could not load invitation."))
      .finally(() => setLoading(false));
  }, [params.token]);

  async function acceptGoal() {
    setAccepting(true);
    setError("");
    try {
      const response = await fetch(`/api/goals/${params.token}/accept`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partnerName: displayName, agreedToPrivacy: agreed }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not accept the goal.");
      localStorage.setItem("cam2_identity", data.partnerIdentity);
      localStorage.setItem("cam2_name", displayName);
      router.push(`/room/${data.roomId}`);
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : "Could not accept the goal.");
    } finally {
      setAccepting(false);
    }
  }

  const taskMinutes = details?.requests.reduce((sum, request) => sum + request.duration_minutes, 0) ?? 0;
  const canAccept = Boolean(displayName.trim()) && agreed && !accepting;

  return (
    <main className="workflow-page">
      <nav className="workflow-nav"><Link href="/" className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link><Link href="/" className="back-link"><ArrowLeft size={15} /> Home</Link></nav>

      {loading ? <section className="invite-loading"><span className="inv-spinner" /> Loading private invitation…</section>
        : error && !details ? <section className="invite-loading"><X size={20} /> {error}</section>
        : details && (
          <div className="inv-shell">
            <header className="inv-hero">
              <span className="inv-kicker"><i /> PRIVATE INVITATION</span>
              <h1>{details.goal.title}</h1>
              <p className="inv-lead">{details.goal.description}</p>
              <p className="inv-from"><span className="inv-from-avatar">{details.goal.creator_name.trim()[0]?.toUpperCase() ?? "?"}</span> Invited by <b>{details.goal.creator_name}</b></p>
            </header>

            <div className="inv-stats">
              <div><Clock3 size={17} /><span>Session</span><strong>{details.goal.duration_minutes} min</strong></div>
              <div><ListChecks size={17} /><span>Tasks</span><strong>{details.requests.length} · {taskMinutes} min</strong></div>
              <div className="prize"><Trophy size={17} /><span>Reward</span><strong>{prizeLabel(details.goal.demo_reward)}</strong></div>
            </div>

            <section className="inv-card" aria-labelledby="inv-tasks">
              <header><h2 id="inv-tasks">Tasks</h2><span>Done one by one, each with its own timer</span></header>
              <ol className="inv-tasks">
                {details.requests.map((request, index) => (
                  <li key={request.id}>
                    <span className="inv-num">{index + 1}</span>
                    <p>{request.title}</p>
                    <b>{request.duration_minutes} min</b>
                  </li>
                ))}
              </ol>
            </section>

            {details.goal.conditions && (
              <section className="inv-card" aria-labelledby="inv-conditions">
                <header><h2 id="inv-conditions">Conditions</h2></header>
                <p className="inv-conditions">{details.goal.conditions}</p>
              </section>
            )}

            {details.goal.status !== "CREATED" ? <div className="form-error">This invitation has already been accepted or ended.</div> : (
              <>
                <section className="inv-rules" aria-labelledby="inv-rules-title">
                  <header>
                    <span className="inv-shield"><ShieldCheck size={20} /></span>
                    <div><span className="inv-kicker green">HOUSE RULES</span><h2 id="inv-rules-title">Everything here stays between you two.</h2></div>
                  </header>
                  <ul>
                    {RULES.map(({ icon: Icon, tone, title, text }) => (
                      <li key={title} className={tone}>
                        <span className="rule-icon"><Icon size={18} /></span>
                        <div><strong>{title}</strong><p>{text}</p></div>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="inv-commit" aria-label="Accept the invitation">
                  <label className="agree-check">
                    <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                    <span className="agree-box" aria-hidden><Check size={14} strokeWidth={3} /></span>
                    <span>I&apos;ve read the rules and agree to keep this session private.</span>
                  </label>

                  <label className="inv-name">
                    <span>Your display name</span>
                    <input required maxLength={40} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How you will appear" autoComplete="nickname" />
                  </label>

                  {error && <div className="form-error">{error}</div>}

                  <div className="inv-actions">
                    <button type="button" className="decline-button" onClick={() => router.push("/")}><X size={17} /> Decline</button>
                    <button type="button" className="primary-button" disabled={!canAccept} onClick={acceptGoal}><Check size={17} /> {accepting ? "Accepting…" : "Accept goal"}</button>
                  </div>
                  {!canAccept && !accepting && <p className="inv-hint">{!agreed ? "Tick the box above to continue." : "Enter a display name to continue."}</p>}
                </section>
              </>
            )}
          </div>
        )}
    </main>
  );
}
