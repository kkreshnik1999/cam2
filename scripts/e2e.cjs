// End-to-end API smoke test against the running dev server.
const BASE = process.env.BASE ?? "http://localhost:3000";
const j = async (res) => ({ status: res.status, body: await res.json().catch(() => ({})) });
let failures = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failures++; };

(async () => {
  const create = await j(await fetch(`${BASE}/api/goals`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    creatorName: "Org", title: "E2E", description: "test", durationMinutes: 30,
    requests: [{ title: "Task A", minutes: 5 }, { title: "Task B", minutes: 8 }, "Task C"],
  }) }));
  check("create goal with timed tasks", create.status === 201, JSON.stringify(create.body).slice(0, 80));
  const { invite_token, room_id, creatorIdentity } = create.body;

  const accept = await j(await fetch(`${BASE}/api/goals/${invite_token}/accept`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partnerName: "Part", agreedToPrivacy: true }) }));
  check("partner accepts", accept.status === 200);
  const partner = accept.body.partnerIdentity;

  const room = async (id) => j(await fetch(`${BASE}/api/rooms/${room_id}`, { headers: { "x-anonymous-id": id } }));
  let r = await room(creatorIdentity);
  check("room returns 3 tasks with minutes", r.body.requests?.length === 3 && r.body.requests[0].duration_minutes === 5 && r.body.requests[1].duration_minutes === 8 && r.body.requests[2].duration_minutes === 10);
  check("current task = first, with started_at", r.body.currentRequestId === r.body.requests[0].id && !!r.body.requests[0].started_at);
  check("serverNow present", !!r.body.serverNow);
  const [a, b, c] = r.body.requests;

  const transition = async (id, who, status, note) => j(await fetch(`${BASE}/api/requests/${id}/transition`, { method: "POST", headers: { "Content-Type": "application/json", "x-anonymous-id": who }, body: JSON.stringify({ status, revisionNote: note }) }));

  check("cannot start task B before A", (await transition(b.id, partner, "IN_PROGRESS")).status === 409);
  check("partner starts A directly (PENDING->IN_PROGRESS)", (await transition(a.id, partner, "IN_PROGRESS")).status === 200);
  check("creator cannot approve unsubmitted", (await transition(a.id, creatorIdentity, "COMPLETED")).status === 409);
  check("partner submits A", (await transition(a.id, partner, "SUBMITTED")).status === 200);
  const rev = await transition(a.id, creatorIdentity, "REVISION_REQUESTED", "fix it");
  check("creator requests revision", rev.status === 200);
  check("partner resubmits A", (await transition(a.id, partner, "SUBMITTED")).status === 200);

  const manage = async (id, body) => j(await fetch(`${BASE}/api/rooms/${room_id}/manage`, { method: "POST", headers: { "Content-Type": "application/json", "x-anonymous-id": id }, body: JSON.stringify(body) }));

  check("partner CANNOT manage", (await manage(partner, { action: "extend_session", minutes: 10 })).status === 403);
  check("organizer extends current task +10", (await manage(creatorIdentity, { action: "extend_task", minutes: 10 })).status === 200);
  r = await room(creatorIdentity);
  check("task A extended_minutes = 10", r.body.requests[0].extended_minutes === 10);
  check("organizer extends session +15", (await manage(creatorIdentity, { action: "extend_session", minutes: 15 })).status === 200);
  r = await room(partner);
  check("session duration now 45", r.body.goal.durationMinutes === 45, `got ${r.body.goal.durationMinutes}`);
  check("organizer edits task C", (await manage(creatorIdentity, { action: "update_task", requestId: c.id, title: "Task C (edited)", minutes: 20 })).status === 200);
  check("organizer adds task D", (await manage(creatorIdentity, { action: "add_task", title: "Task D", minutes: 7 })).status === 200);
  r = await room(creatorIdentity);
  check("now 4 tasks, C edited, D=7min", r.body.requests.length === 4 && r.body.requests[2].title === "Task C (edited)" && r.body.requests[2].duration_minutes === 20 && r.body.requests[3].duration_minutes === 7);

  const approve = await transition(a.id, creatorIdentity, "COMPLETED");
  check("creator approves A -> jump to B", approve.status === 200 && approve.body.nextTaskId === b.id, JSON.stringify(approve.body));
  r = await room(partner);
  check("current is now B and B started", r.body.currentRequestId === b.id && !!r.body.requests[1].started_at);
  check("A has completed_at", !!r.body.requests[0].completed_at);
  check("cannot edit completed A", (await manage(creatorIdentity, { action: "update_task", requestId: a.id, title: "x" })).status === 409);
  check("organizer restarts timer on B", (await manage(creatorIdentity, { action: "restart_task" })).status === 200);
  check("organizer deletes D", (await manage(creatorIdentity, { action: "delete_task", requestId: r.body.requests[3].id })).status === 200);
  check("bad extend rejected", (await manage(creatorIdentity, { action: "extend_task", minutes: 99999 })).status === 400);

  for (const t of [b, c]) {
    check(`B/C flow start ${t.id.slice(0, 4)}`, (await transition(t.id, partner, "IN_PROGRESS")).status === 200);
    check("submit", (await transition(t.id, partner, "SUBMITTED")).status === 200);
    const done = await transition(t.id, creatorIdentity, "COMPLETED");
    check("approve", done.status === 200, `goalCompleted=${done.body.goalCompleted}`);
  }
  r = await room(creatorIdentity);
  check("goal COMPLETED after last task", r.body.goal.status === "COMPLETED" && r.body.currentRequestId === null);

  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
