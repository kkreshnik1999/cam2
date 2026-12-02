"use client";

import { LiveKitRoom } from "@livekit/components-react";
import { createClient } from "@supabase/supabase-js";
import { Check, Clock3, ExternalLink, Lock, LockOpen, LogOut, Mic, Pencil, Play, Plus, Radio, RotateCcw, Send, Settings2, Sparkles, Target, Trash2, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { VideoStage } from "@/components/video-stage";

interface TaskItem {
  id: string;
  title: string;
  status: string;
  revision_note: string | null;
  sort_order: number;
  duration_minutes: number;
  extended_minutes: number;
  started_at: string | null;
  completed_at: string | null;
}
interface RoomData {
  serverNow: string;
  goal: { id: string; title: string; description: string; demoReward: string; durationMinutes: number; extendedMinutes: number; status: string; creatorName: string; partnerName: string; startedAt: string | null; completedAt: string | null; discordUrl: string | null };
  role: "CREATOR" | "PARTNER";
  currentRequestId: string | null;
  requests: TaskItem[];
}
interface Celebration { key: string; done: string; next: string | null }

const statusLabels: Record<string, string> = {
  PENDING: "Not started",
  ACCEPTED: "Accepted",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Waiting for approval",
  COMPLETED: "Completed",
  REVISION_REQUESTED: "Revision requested",
};

function formatClock(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${String(minutes).padStart(2, "0")}:${rest}`;
}

function TimerRing({ remaining, total }: { remaining: number; total: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0;
  const tone = remaining < 0 ? "over" : ratio < 0.2 ? "warn" : "ok";

  return (
    <div className={`timer-ring ${tone}`} role="timer" aria-label="Task time remaining">
      <svg viewBox="0 0 80 80" aria-hidden>
        <circle className="ring-track" cx="40" cy="40" r={radius} />
        <circle className="ring-value" cx="40" cy="40" r={radius} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} />
      </svg>
      <div>
        <strong>{remaining < 0 ? `+${formatClock(-remaining)}` : formatClock(remaining)}</strong>
        <span>{remaining < 0 ? "overtime" : "left"}</span>
      </div>
    </div>
  );
}

const NO_REWARD = "No reward specified";

function prizeLabel(reward: string) {
  const text = reward?.trim();
  return !text || text === NO_REWARD ? "Goal achieved" : text;
}

function RewardCard({ reward, tasks, current }: { reward: string; tasks: TaskItem[]; current: string | null }) {
  const total = tasks.length;
  const done = tasks.filter((task) => task.status === "COMPLETED").length;
  const ratio = total ? done / total : 0;
  const left = total - done;
  const unlocked = total > 0 && left === 0;
  const tier = unlocked ? "unlocked" : ratio >= 0.75 ? "almost" : ratio >= 0.4 ? "halfway" : "start";
  const caption = unlocked ? "UNLOCKED" : left === 1 ? "1 TASK TO UNLOCK" : `${left} TASKS TO UNLOCK`;

  return (
    <section className={`reward-card ${tier}`} style={{ "--p": ratio } as React.CSSProperties} aria-label="Progress to reward">
      <span className="reward-shine" aria-hidden />
      <span className="reward-ping" key={done} aria-hidden />

      <div className="reward-top">
        <div className="reward-icon" aria-hidden>
          {unlocked ? <LockOpen size={20} /> : <Trophy size={21} />}
          <Sparkles className="spark s1" size={11} />
          <Sparkles className="spark s2" size={9} />
          <Sparkles className="spark s3" size={10} />
        </div>
        <div className="reward-info">
          <span className="reward-kicker">{unlocked ? <Sparkles size={10} /> : <Lock size={10} />} REWARD · {caption}</span>
          <strong className="reward-prize">{prizeLabel(reward)}</strong>
        </div>
        <b className="reward-pct" key={Math.round(ratio * 100)}>{Math.round(ratio * 100)}<small>%</small></b>
      </div>

      <div className="reward-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
        <div className="reward-fill" style={{ width: `${ratio * 100}%` }} />
        <div className="reward-nodes">
          {tasks.map((task, index) => (
            <i key={task.id} className={task.status === "COMPLETED" ? "done" : task.id === current ? "now" : ""} style={{ left: `${((index + 1) / total) * 100}%` }} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default function RoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const [data, setData] = useState<RoomData | null>(null);
  const [identity, setIdentity] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [livekitToken, setLivekitToken] = useState("");
  const [livekitUrl, setLivekitUrl] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const [skew, setSkew] = useState(0);
  const [busy, setBusy] = useState(false);

  const [managing, setManaging] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftMinutes, setDraftMinutes] = useState(10);
  const [newTitle, setNewTitle] = useState("");
  const [newMinutes, setNewMinutes] = useState(10);
  const [revising, setRevising] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");

  const [seenPartner, setSeenPartner] = useState<string | null | undefined>(undefined);
  const [joinNotice, setJoinNotice] = useState<string | null>(null);
  const [seenCurrent, setSeenCurrent] = useState<string | null | undefined>(undefined);
  const [celebration, setCelebration] = useState<Celebration | null>(null);

  const loadRoom = useCallback(async () => {
    const storedIdentity = localStorage.getItem("cam2_identity") ?? "";
    const storedName = localStorage.getItem("cam2_name") ?? "Anonymous";
    setIdentity(storedIdentity);
    setDisplayName(storedName);

    const response = await fetch(`/api/rooms/${params.roomId}`, { headers: { "x-anonymous-id": storedIdentity }, cache: "no-store" });
    const responseData = await response.json();
    if (!response.ok) throw new Error(responseData.error ?? "Could not load room.");
    setSkew(new Date(responseData.serverNow).getTime() - Date.now());
    setData(responseData);
  }, [params.roomId]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(() => {
      tick();
      loadRoom().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Could not load room."));
    }, 0);
    const poll = window.setInterval(() => loadRoom().catch(() => undefined), 3000);
    const timer = window.setInterval(tick, 1000);
    return () => { window.clearInterval(poll); window.clearInterval(timer); window.clearTimeout(first); };
  }, [loadRoom]);

  useEffect(() => {
    if (!data || !identity) return;

    fetch(`/api/rooms/${params.roomId}/token`, { method: "POST", headers: { "x-anonymous-id": identity, "x-display-name": displayName } })
      .then(async (response) => ({ response, body: await response.json() }))
      .then(({ response, body }) => { if (!response.ok) throw new Error(body.error ?? "Could not connect."); setLivekitToken(body.token); setLivekitUrl(body.url); })
      .catch((tokenError) => setError(tokenError instanceof Error ? tokenError.message : "Could not connect."));

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;

    const supabase = createClient(url, key);
    const channel = supabase.channel(`goal:${data.goal.id}`).on("broadcast", { event: "request-updated" }, () => loadRoom());
    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.goal.id, identity, displayName, params.roomId, loadRoom]);

  /* ---- tell the organizer the moment the partner joins while they are already here ---- */
  const partnerName = data?.goal.partnerName ?? null;
  if (data && seenPartner !== partnerName) {
    setSeenPartner(partnerName);
    if (seenPartner === null && partnerName && data.role === "CREATOR") setJoinNotice(partnerName);
  }

  useEffect(() => {
    if (!joinNotice) return;
    const timeout = window.setTimeout(() => setJoinNotice(null), 9000);
    return () => window.clearTimeout(timeout);
  }, [joinNotice]);

  /* ---- jump to the next task: detect the moment the current task changes ---- */
  const currentId = data?.currentRequestId ?? null;
  if (data && seenCurrent !== currentId) {
    setSeenCurrent(currentId);
    if (seenCurrent) {
      const finished = data.requests.find((task) => task.id === seenCurrent && task.status === "COMPLETED");
      if (finished) {
        const upcoming = data.requests.find((task) => task.id === currentId);
        setCelebration({ key: finished.id, done: finished.title, next: upcoming?.title ?? null });
      }
    }
    setRevising(false);
    setRevisionNote("");
  }

  useEffect(() => {
    if (!celebration) return;
    const timeout = window.setTimeout(() => setCelebration(null), 4600);
    return () => window.clearTimeout(timeout);
  }, [celebration]);

  const nowMs = now + skew;
  const tasks = useMemo(() => data?.requests ?? [], [data]);
  const current = tasks.find((task) => task.id === data?.currentRequestId) ?? null;
  const currentIndex = current ? tasks.findIndex((task) => task.id === current.id) : -1;
  const completedCount = tasks.filter((task) => task.status === "COMPLETED").length;
  const totalCount = tasks.length;
  const progress = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;
  const isOrganizer = data?.role === "CREATOR";
  // The partner commits to the session: no leaving/cancelling until it ends.
  const locked = data?.role === "PARTNER" && data.goal.status === "ACTIVE";

  useEffect(() => {
    if (!locked) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [locked]);

  function blockedLeave(event: React.MouseEvent) {
    if (!locked) return;
    event.preventDefault();
    setError("You are locked in until the session ends.");
  }

  const sessionRemaining = useMemo(() => {
    if (!data) return 0;
    const total = data.goal.durationMinutes * 60;
    if (!data.goal.startedAt || !now) return total;
    return total - Math.floor((nowMs - new Date(data.goal.startedAt).getTime()) / 1000);
  }, [data, now, nowMs]);

  function taskTotalSeconds(task: TaskItem) { return (task.duration_minutes + task.extended_minutes) * 60; }
  function taskRemaining(task: TaskItem) {
    const total = taskTotalSeconds(task);
    if (!task.started_at || !now) return total;
    return total - Math.floor((nowMs - new Date(task.started_at).getTime()) / 1000);
  }
  const plannedMinutes = tasks.filter((task) => task.status !== "COMPLETED").reduce((sum, task) => sum + task.duration_minutes + task.extended_minutes, 0);

  async function broadcastUpdate(payload: Record<string, unknown>) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key || !data) return;
    const supabase = createClient(url, key);
    const channel = supabase.channel(`goal:${data.goal.id}`);
    await channel.subscribe();
    await channel.send({ type: "broadcast", event: "request-updated", payload });
    await supabase.removeChannel(channel);
  }

  async function transitionRequest(requestId: string, status: string, note?: string) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/requests/${requestId}/transition`, { method: "POST", headers: { "Content-Type": "application/json", "x-anonymous-id": identity }, body: JSON.stringify({ status, revisionNote: note }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "Could not update the task."); return; }
      await loadRoom();
      await broadcastUpdate({ requestId, status });
    } finally { setBusy(false); }
  }

  async function manage(action: string, payload: Record<string, unknown> = {}) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/rooms/${params.roomId}/manage`, { method: "POST", headers: { "Content-Type": "application/json", "x-anonymous-id": identity }, body: JSON.stringify({ action, ...payload }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "Could not update the session."); return false; }
      await loadRoom();
      await broadcastUpdate({ action });
      return true;
    } finally { setBusy(false); }
  }

  function startEditing(task: TaskItem) {
    setEditingId(task.id);
    setDraftTitle(task.title);
    setDraftMinutes(task.duration_minutes);
  }

  async function saveEdit() {
    if (!editingId) return;
    if (await manage("update_task", { requestId: editingId, title: draftTitle, minutes: draftMinutes })) setEditingId(null);
  }

  async function addTask() {
    if (!newTitle.trim()) return;
    if (await manage("add_task", { title: newTitle, minutes: newMinutes })) { setNewTitle(""); setNewMinutes(10); }
  }

  /* ---- actions for the current task ---- */
  function currentActions(task: TaskItem) {
    if (!data) return null;
    const lock = <span className="wait-chip"><Clock3 size={12} /> {isOrganizer ? "Waiting for your partner" : "Waiting for the organizer"}</span>;

    if (data.role === "PARTNER") {
      if (task.status === "PENDING" || task.status === "ACCEPTED") return <button className="act primary" disabled={busy} onClick={() => transitionRequest(task.id, "IN_PROGRESS")}><Play size={14} /> Start task</button>;
      if (task.status === "IN_PROGRESS" || task.status === "REVISION_REQUESTED") return <button className="act primary" disabled={busy} onClick={() => transitionRequest(task.id, "SUBMITTED")}><Send size={14} /> Submit for review</button>;
      return lock;
    }

    if (task.status === "SUBMITTED") {
      if (revising) {
        return (
          <div className="revise-box">
            <input autoFocus value={revisionNote} maxLength={200} onChange={(event) => setRevisionNote(event.target.value)} placeholder="What should be revised?" onKeyDown={(event) => { if (event.key === "Enter" && revisionNote.trim()) { void transitionRequest(task.id, "REVISION_REQUESTED", revisionNote.trim()); setRevising(false); setRevisionNote(""); } }} />
            <button className="act ghost" onClick={() => { setRevising(false); setRevisionNote(""); }} aria-label="Cancel"><X size={14} /></button>
            <button className="act primary" disabled={busy || !revisionNote.trim()} onClick={() => { void transitionRequest(task.id, "REVISION_REQUESTED", revisionNote.trim()); setRevising(false); setRevisionNote(""); }}>Send</button>
          </div>
        );
      }
      return (
        <div className="act-row">
          <button className="act approve" disabled={busy} onClick={() => transitionRequest(task.id, "COMPLETED")}><Check size={14} /> Approve & next</button>
          <button className="act ghost" disabled={busy} onClick={() => setRevising(true)}>Request revision</button>
        </div>
      );
    }
    return lock;
  }

  if (!data) {
    return <main className="room-page room-loading"><Target size={28} /><p>{error || "Opening secure room..."}</p></main>;
  }

  if (data.goal.status === "ENDED") {
    return (
      <main className="completion-page ended">
        <div className="completion-mark ended-mark"><X size={34} /></div>
        <span className="completion-kicker">SESSION ENDED</span>
        <h1>Session closed</h1>
        <p>{isOrganizer ? "You ended this session." : "The organizer ended this session. You are free to leave."}</p>
        <section className="completion-stats">
          <div><span>Completed tasks</span><strong>{completedCount} / {totalCount}</strong></div>
          <div><span>Time extended</span><strong>{data.goal.extendedMinutes > 0 ? `+${data.goal.extendedMinutes} min` : "None"}</strong></div>
        </section>
        <Link href="/" className="discord-button">RETURN HOME</Link>
      </main>
    );
  }

  if (data.goal.status === "COMPLETED") {
    const duration = data.goal.startedAt && data.goal.completedAt ? Math.max(1, Math.round((new Date(data.goal.completedAt).getTime() - new Date(data.goal.startedAt).getTime()) / 60000)) : data.goal.durationMinutes;
    return (
      <main className="completion-page">
        <div className="reward-reveal" aria-hidden>
          <div className="reveal-rays" />
          <div className="reveal-confetti">
            {Array.from({ length: 28 }, (_, index) => <i key={index} style={{ "--a": `${index * 12.9}deg`, "--d": `${120 + (index % 4) * 38}px`, "--delay": `${300 + (index % 7) * 70}ms`, "--h": `${(index * 53) % 360}` } as React.CSSProperties} />)}
          </div>
          <div className="reveal-trophy"><Trophy size={44} strokeWidth={1.6} /></div>
        </div>
        <span className="completion-kicker">YOU EARNED</span>
        <div className="reveal-prize"><span>{prizeLabel(data.goal.demoReward)}</span></div>
        <h1>GOAL ACHIEVED</h1>
        <p>All tasks have been successfully completed.</p>
        <section className="completion-stats">
          <div><span>Completed tasks</span><strong>{completedCount} / {totalCount}</strong></div>
          <div><span>Time extended</span><strong>{data.goal.extendedMinutes > 0 ? `+${data.goal.extendedMinutes} min` : "None"}</strong></div>
          <div><span>Session duration</span><strong>{duration} min</strong></div>
          <div><span>Completion date</span><strong>{data.goal.completedAt ? new Date(data.goal.completedAt).toLocaleDateString() : "Today"}</strong></div>
        </section>
        {data.goal.discordUrl && <a className="discord-button" href={data.goal.discordUrl} target="_blank" rel="noreferrer">CONTINUE TO DISCORD <ExternalLink size={17} /></a>}
        <Link href="/" className="completion-home">Return home</Link>
      </main>
    );
  }

  const currentRemaining = current ? taskRemaining(current) : 0;
  const sessionTone = sessionRemaining < 0 ? "over" : sessionRemaining < 300 ? "warn" : "";

  return (
    <main className="room-page">
      <header className="room-header">
        <Link href="/" className="brand" onClick={blockedLeave}><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link>
        <div className="room-title"><span><Radio size={12} /> LIVE</span><strong>{data.goal.title}</strong></div>
        <div className="room-tools">
          <span className={`session-clock ${sessionTone}`} title="Session time left"><Clock3 size={13} /> {sessionRemaining < 0 ? `+${formatClock(-sessionRemaining)}` : formatClock(sessionRemaining)}</span>
          <span className="connection-dot">Connected</span>
          {locked
            ? <span className="exit-locked" role="img" aria-label="Leaving is locked until the session ends" title="Locked until the session ends"><Lock size={16} /></span>
            : <Link href="/" aria-label="Leave session"><LogOut size={17} /></Link>}
        </div>
      </header>

      <div className="room-layout">
        <section className="video-workspace">
          {livekitUrl && livekitToken ? (
            <LiveKitRoom video={true} audio={true} token={livekitToken} serverUrl={livekitUrl} connect className="livekit-room">
              <VideoStage localLabel={data.role === "CREATOR" ? "Organizer" : "Partner"} canLeave={!locked} onLeave={() => router.push("/")} />
            </LiveKitRoom>
          ) : <div className="video-loading"><Mic size={24} /><p>{error || "Connecting to live video..."}</p></div>}

          {current && (
            <div className={`task-hud ${currentRemaining < 0 ? "over" : ""}`} key={current.id}>
              <span className="hud-index">TASK {currentIndex + 1}/{totalCount}</span>
              <strong>{current.title}</strong>
              <b>{currentRemaining < 0 ? `+${formatClock(-currentRemaining)}` : formatClock(currentRemaining)}</b>
            </div>
          )}

          {celebration && (
            <div className="celebrate" key={celebration.key} role="status">
              <div className="confetti" aria-hidden>
                {Array.from({ length: 22 }, (_, index) => <i key={index} style={{ "--a": `${index * 16.4}deg`, "--d": `${70 + (index % 4) * 26}px`, "--delay": `${(index % 5) * 40}ms`, "--h": `${(index * 47) % 360}` } as React.CSSProperties} />)}
              </div>
              <div className="celebrate-check"><Check size={26} strokeWidth={3} /></div>
              <span>TASK COMPLETE</span>
              <strong>{celebration.done}</strong>
              {celebration.next && <p>Up next: <b>{celebration.next}</b></p>}
              <em className="celebrate-reward"><Trophy size={12} /> {progress}% of the way to {prizeLabel(data.goal.demoReward)}</em>
            </div>
          )}
        </section>

        <aside className="room-sidebar">
          <section className="goal-summary">
            <div className="goal-summary-head">
              <div><span>GOAL PROGRESS</span><strong>{progress}%</strong></div>
              <span className={`countdown ${sessionTone}`}>{sessionRemaining < 0 ? `+${formatClock(-sessionRemaining)}` : formatClock(sessionRemaining)}</span>
            </div>
            <RewardCard reward={data.goal.demoReward} tasks={tasks} current={data.currentRequestId} />
            <div className="request-totals"><span><b>{completedCount}</b> done</span><span><b>{totalCount - completedCount}</b> left</span><span><b>{plannedMinutes}</b> min planned</span></div>
          </section>

          <div className="side-scroll">
            {locked && (
              <div className="lock-note">
                <span className="lock-ico"><Lock size={16} /></span>
                <div><strong>Locked in until the end</strong><p>You can&apos;t leave or cancel mid-session. Finish every task to unlock your reward.</p></div>
              </div>
            )}
            {current && (
              <section className={`current-task ${currentRemaining < 0 ? "over" : ""}`} key={current.id}>
                <div className="current-head">
                  <span className="panel-kicker">NOW · TASK {currentIndex + 1} OF {totalCount}</span>
                  <span className={`status-chip ${current.status.toLowerCase()}`}>{statusLabels[current.status]}</span>
                </div>
                <div className="current-body">
                  <h2>{current.title}</h2>
                  <TimerRing remaining={currentRemaining} total={taskTotalSeconds(current)} />
                </div>
                <p className="current-meta"><Clock3 size={12} /> {current.duration_minutes} min{current.extended_minutes > 0 && <em>+{current.extended_minutes} extended</em>}</p>
                {current.revision_note && <p className="revision-note">Revision: {current.revision_note}</p>}
                <div className="current-actions">{currentActions(current)}</div>

                {isOrganizer && (
                  <div className="extend-row" aria-label="Extend this task">
                    <span>Extend</span>
                    {[5, 10, 15].map((minutes) => <button key={minutes} disabled={busy} onClick={() => manage("extend_task", { requestId: current.id, minutes })}>+{minutes}m</button>)}
                    <button className="icon" disabled={busy} onClick={() => manage("restart_task", { requestId: current.id })} title="Restart timer" aria-label="Restart timer"><RotateCcw size={13} /></button>
                  </div>
                )}
              </section>
            )}

            <section className="request-panel">
              <header>
                <div><span className="panel-kicker">PLAN</span><h2>{completedCount} of {totalCount} complete</h2></div>
                {isOrganizer && <button className={`manage-toggle ${managing ? "on" : ""}`} onClick={() => { setManaging((value) => !value); setEditingId(null); }}><Settings2 size={14} /> {managing ? "Done" : "Manage"}</button>}
              </header>

              <div className="room-requests">
                {tasks.map((task, index) => {
                  const isCurrent = task.id === data.currentRequestId;
                  const isDone = task.status === "COMPLETED";
                  const editing = editingId === task.id;
                  const usedSeconds = task.started_at && task.completed_at ? Math.max(0, Math.round((new Date(task.completed_at).getTime() - new Date(task.started_at).getTime()) / 1000)) : 0;
                  return (
                    <article key={task.id} className={`task-row ${isDone ? "done" : isCurrent ? "active" : "upcoming"}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                      <span className={`room-request-status ${task.status.toLowerCase()}`}>
                        {isDone ? <Check size={13} strokeWidth={3} /> : isCurrent ? <Play size={10} fill="currentColor" /> : <Lock size={11} />}
                      </span>
                      {editing ? (
                        <div className="edit-box">
                          <input value={draftTitle} maxLength={160} onChange={(event) => setDraftTitle(event.target.value)} aria-label="Task title" />
                          <label><input type="number" min={1} max={240} value={draftMinutes} onChange={(event) => setDraftMinutes(Math.min(240, Math.max(1, Number(event.target.value) || 1)))} aria-label="Minutes" /><em>min</em></label>
                          <div className="edit-actions"><button className="act primary" disabled={busy || !draftTitle.trim()} onClick={saveEdit}><Check size={13} /> Save</button><button className="act ghost" onClick={() => setEditingId(null)}>Cancel</button></div>
                        </div>
                      ) : (
                        <div className="task-text">
                          <h3>{task.title}</h3>
                          <span>
                            {isDone ? `Done${usedSeconds ? ` · ${formatClock(usedSeconds)}` : ""}` : isCurrent ? statusLabels[task.status] : "Up next"}
                            {!isDone && <i> · {task.duration_minutes + task.extended_minutes} min</i>}
                          </span>
                        </div>
                      )}
                      {managing && !isDone && !editing && (
                        <div className="row-tools">
                          <button onClick={() => startEditing(task)} aria-label="Edit task" title="Edit"><Pencil size={13} /></button>
                          {tasks.length > 1 && <button className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove this task?")) void manage("delete_task", { requestId: task.id }); }} aria-label="Remove task" title="Remove"><Trash2 size={13} /></button>}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {isOrganizer && managing && (
                <div className="manage-panel">
                  <div className="manage-block">
                    <span className="panel-kicker">ADD TASK</span>
                    <div className="add-row">
                      <input value={newTitle} maxLength={160} onChange={(event) => setNewTitle(event.target.value)} placeholder="New task…" onKeyDown={(event) => { if (event.key === "Enter") void addTask(); }} />
                      <label><input type="number" min={1} max={240} value={newMinutes} onChange={(event) => setNewMinutes(Math.min(240, Math.max(1, Number(event.target.value) || 1)))} aria-label="Minutes" /><em>min</em></label>
                      <button className="act primary" disabled={busy || !newTitle.trim()} onClick={addTask} aria-label="Add task"><Plus size={15} /></button>
                    </div>
                  </div>
                  <div className="manage-block">
                    <span className="panel-kicker"><Sparkles size={10} /> EXTEND SESSION</span>
                    <div className="chip-row">
                      {[15, 30, 60].map((minutes) => <button key={minutes} disabled={busy} onClick={() => manage("extend_session", { minutes })}>+{minutes} min</button>)}
                    </div>
                    {data.goal.extendedMinutes > 0 && <p className="manage-note">Extended by {data.goal.extendedMinutes} min so far.</p>}
                  </div>
                  <div className="manage-block">
                    <span className="panel-kicker">END SESSION</span>
                    <button className="act danger" disabled={busy} onClick={() => { if (window.confirm("End this session for both of you? This cannot be undone.")) void manage("end_session"); }}><X size={14} /> End session for everyone</button>
                    <p className="manage-note">Your partner is locked in until the session ends — only you can end it early.</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        </aside>
      </div>
      {joinNotice && (
        <div className="join-toast" role="alert" onClick={() => setJoinNotice(null)}>
          <span className="join-toast-avatar">{joinNotice.trim()[0]?.toUpperCase() ?? "?"}</span>
          <div><strong>{joinNotice} joined the session</strong><span>They&apos;re here — the clock is running. Say hi!</span></div>
          <X size={14} />
        </div>
      )}
      {error && <div className="room-error" onClick={() => setError("")}>{error}</div>}
    </main>
  );
}
