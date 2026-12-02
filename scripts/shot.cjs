// Headless screenshot helper (Chrome/Edge over raw CDP, no extra deps).
// Usage: node scripts/shot.cjs <config.json>
// config: { shots: [{ name, url, width, height, mobile, storage: {k:v}, evalBefore, waitMs, fullPage }] }
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const BROWSER = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const OUT = path.join(__dirname, "..", ".shots");
const BASE = process.env.BASE ?? "http://localhost:3000";
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const config = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "cam2-shot-"));
  const proc = spawn(BROWSER, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });

  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === "page")) break; } catch { /* retry */ }
    await sleep(250);
  }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => { const msg = JSON.parse(event.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } });
  const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => {
    const res = (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result;
    if (res?.exceptionDetails) console.log("  eval error:", res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    return res?.result?.value;
  };

  await send("Page.enable");
  const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
  for (const shot of config.shots) {
    if (only && !only.includes(shot.name)) continue;
    const width = shot.width ?? 1280;
    const height = shot.height ?? 900;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: shot.scale ?? 1, mobile: Boolean(shot.mobile) });
    await send("Page.navigate", { url: BASE + "/robots.txt" });
    await sleep(600);
    if (shot.storage) await evaluate(`Object.entries(${JSON.stringify(shot.storage)}).forEach(([k, v]) => localStorage.setItem(k, v))`);
    await send("Page.navigate", { url: BASE + shot.url });
    await sleep(shot.waitMs ?? 2500);
    if (shot.evalBefore) { await evaluate(shot.evalBefore); await sleep(shot.afterEvalMs ?? 900); }
    let clip;
    if (shot.fullPage) {
      const full = await evaluate("Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)");
      clip = { x: 0, y: 0, width, height: Math.min(full, 4000), scale: 1 };
    }
    const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: Boolean(shot.fullPage), ...(clip ? { clip } : {}) });
    const file = path.join(OUT, `${shot.name}.png`);
    fs.writeFileSync(file, Buffer.from(result.result.data, "base64"));
    const overflow = await evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth ? 'HORIZONTAL OVERFLOW ' + document.documentElement.scrollWidth + ' > ' + document.documentElement.clientWidth : 'no h-overflow'");
    console.log(`${shot.name}: ${file}  [${overflow}]`);
  }
  ws.close();
  proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}

main().catch((error) => { console.error(error); process.exit(1); });
