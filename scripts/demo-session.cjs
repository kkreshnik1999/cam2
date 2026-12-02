// Creates an active demo session and prints the room + identities (for manual UI checks).
const B = process.env.BASE ?? "http://localhost:3000";
(async () => {
  const post = (url, body) => fetch(B + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  const c = await post("/api/goals", {
    creatorName: "Kreshnik", title: "Launch campaign assets", description: "demo", durationMinutes: 60, demoReward: process.env.REWARD ?? "500 points",
    requests: [{ title: "Brand direction", minutes: 10 }, { title: "Campaign landing page", minutes: 20 }, { title: "Social media kit", minutes: 15 }, { title: "Final review", minutes: 5 }],
  });
  const a = await post(`/api/goals/${c.invite_token}/accept`, { partnerName: "Arta", agreedToPrivacy: true });
  console.log(JSON.stringify({ room: c.room_id, creator: c.creatorIdentity, partner: a.partnerIdentity }));
})();
