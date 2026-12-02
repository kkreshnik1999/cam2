// Builds scripts/shots.json with real sessions so every UI state can be captured.
const fs = require("node:fs");
const path = require("node:path");
const FAKE_IP = `10.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}`;
const B = process.env.BASE ?? "http://localhost:3000";
const post = (url, body) => fetch(B + url, { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": FAKE_IP }, body: JSON.stringify(body) }).then((r) => r.json());
const goal = (title) => post("/api/goals", {
  creatorName: "Kreshnik", title, description: "Create the full launch kit for the new product campaign together.", demoReward: "500 points", durationMinutes: 60,
  conditions: "Camera on at all times. Be respectful and stay focused.",
  requests: [{ title: "Brand direction", minutes: 10 }, { title: "Campaign landing page", minutes: 20 }, { title: "Social media kit", minutes: 15 }, { title: "Final review", minutes: 5 }],
});

(async () => {
  const invite = await goal("Launch campaign assets");
  const active = await goal("Launch campaign assets");
  const acc = await post(`/api/goals/${active.invite_token}/accept`, { partnerName: "Arta", agreedToPrivacy: true });
  const ended = await goal("Ended demo");
  await post(`/api/goals/${ended.invite_token}/accept`, { partnerName: "Arta", agreedToPrivacy: true });
  await fetch(`${B}/api/rooms/${ended.room_id}/manage`, { method: "POST", headers: { "Content-Type": "application/json", "x-anonymous-id": ended.creatorIdentity }, body: JSON.stringify({ action: "end_session" }) });

  const sizes = { d: { width: 1280, height: 900 }, m: { width: 390, height: 844, mobile: true, scale: 2 }, t: { width: 820, height: 1000 } };
  const shots = [];
  for (const [key, size] of Object.entries(sizes)) {
    shots.push({ name: `invite-${key}`, url: `/join/${invite.invite_token}`, fullPage: true, ...size });
    shots.push({ name: `partner-room-${key}`, url: `/room/${active.room_id}`, storage: { cam2_identity: acc.partnerIdentity, cam2_name: "Arta" }, waitMs: 3500, ...size });
    shots.push({ name: `ended-${key}`, url: `/room/${ended.room_id}`, storage: { cam2_identity: ended.creatorIdentity, cam2_name: "Kreshnik" }, waitMs: 2500, ...size });
  }
  // Real-viewport captures (no full page) for sticky bars, plus organizer / create flows.
  const orgGoals = { d: await goal("Organizer toast demo"), m: await goal("Organizer toast demo") };
  const fill = `window.__fill = (sel, val) => { const el = document.querySelector(sel); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); };
    __fill('input[placeholder="How you will appear"]', 'Kreshnik'); __fill('input[placeholder="Launch the campaign assets"]', 'Launch campaign'); __fill('textarea[placeholder="Describe the outcome you want to achieve"]', 'Ship the whole kit together'); document.querySelectorAll('input[placeholder="Write a clear task"]').forEach((el, i) => __fill('input[placeholder="Write a clear task"]', 'Task ' + (i + 1)));`;
  const submit = `document.querySelector('form.goal-form').requestSubmit();`;
  const joinAfter = `(async () => { const t = document.querySelector('.invite-box span').textContent.split('/').pop(); await fetch('/api/goals/' + t + '/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ partnerName: 'Arta', agreedToPrivacy: true }) }); await new Promise(r => setTimeout(r, 4500)); })()`;
  const sleepExpr = (ms) => `new Promise(r => setTimeout(r, ${ms}))`;
  for (const [key, size] of Object.entries({ d: sizes.d, m: sizes.m })) {
    shots.push({ name: `invite-bottom-${key}`, url: `/join/${invite.invite_token}`, evalBefore: "window.scrollTo(0, document.body.scrollHeight)", ...size });
    shots.push({ name: `invite-mid-${key}`, url: `/join/${invite.invite_token}`, evalBefore: "window.scrollTo(0, 400)", ...size });
    shots.push({ name: `create-waiting-${key}`, url: "/create", evalBefore: `(async () => { ${fill} ${submit} await ${sleepExpr(2200)}; window.scrollTo(0, 0); })()`, afterEvalMs: 600, ...size });
    shots.push({ name: `create-joined-${key}`, url: "/create", evalBefore: `(async () => { ${fill} ${submit} await ${sleepExpr(4500)}; await ${joinAfter}; window.scrollTo(0, 0); })()`, afterEvalMs: 600, ...size });
    shots.push({ name: `org-toast-${key}`, url: `/room/${orgGoals[key].room_id}`, storage: { cam2_identity: orgGoals[key].creatorIdentity, cam2_name: "Kreshnik" }, evalBefore: `fetch('/api/goals/${orgGoals[key].invite_token}/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ partnerName: 'Arta', agreedToPrivacy: true }) }).then(() => ${sleepExpr(4500)})`, afterEvalMs: 300, ...size });
    shots.push({ name: `partner-lock-${key}`, url: `/room/${active.room_id}`, storage: { cam2_identity: acc.partnerIdentity, cam2_name: "Arta" }, evalBefore: "window.scrollTo(0, 560); document.querySelector('.room-side, aside')?.scrollTo(0, 0)", waitMs: 3500, ...size });
  }
  fs.writeFileSync(path.join(__dirname, "shots.json"), JSON.stringify({ shots }, null, 1));
  fs.writeFileSync(path.join(__dirname, "shots.meta.json"), JSON.stringify({ invite, active, acc, ended }, null, 1));
  console.log("config written:", shots.length, "shots");
})();



