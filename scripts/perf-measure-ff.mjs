// Dev-only Free-form perf harness (NOT part of the production bundle). Node >= 22.
//   npm run build && npx vite preview --bypass-lock --port 5210 --strictPort &
//   node scripts/perf-measure-ff.mjs [out.json]
// Seeds Free-form maps (1k, 5k goals) via raw IndexedDB, then drives mouse pan + wheel zoom over CDP
// while a page-side rAF recorder logs frame times. Desktop 1280x800 at 1x and 4x CPU throttle.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedSource } from "./seed-perf.mjs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const APP = process.env.APP_URL ?? "http://localhost:5210/";
const PORT = 9334, OUT = process.argv[2] ?? "perf-ff-results.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "harada-perf-ff-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--window-size=1280,800", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" });
const cleanup = async () => { try { chrome.kill("SIGKILL"); } catch {} await sleep(300); rmSync(profile, { recursive: true, force: true }); };
let ws, nextId = 1; const pending = new Map();
const send = (method, params = {}) => { const id = nextId++; ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); };
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const pct = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
class Pacer { constructor() { this.n = performance.now(); } async tick() { this.n += 16.7; const w = this.n - performance.now(); if (w > 0) await sleep(w); else this.n = performance.now(); } }
const dom = () => ev(`(()=>{const s=document.querySelector('.ff-stage');return{all:s.querySelectorAll('*').length,cards:s.querySelectorAll('.ff-card').length,blocks:s.querySelectorAll('.ff-block').length,edgePathLen:(s.querySelector('.ff-edges path')?.getAttribute('d')||'').length}})()`);

async function measure(label, fn) {
  const t0 = await ev("performance.now()"); await fn(); const t1 = await ev("performance.now()");
  const fr = await ev(`window.__fr.filter(t=>t>=${t0}&&t<=${t1})`);
  const d = fr.slice(1).map((t, i) => t - fr[i]), s = [...d].sort((a, b) => a - b);
  return { label, frames: fr.length, fps: +(((fr.length - 1) / (fr.at(-1) - fr[0])) * 1000).toFixed(1), p50: +pct(s, 0.5).toFixed(1), p95: +pct(s, 0.95).toFixed(1), max: +s.at(-1).toFixed(1), over33: d.filter((x) => x > 33.4).length };
}
const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
async function pan(cx, cy, r, n) {
  const p = new Pacer(), pts = Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 4) - r, cy + r * Math.sin((i / n) * Math.PI * 4)]);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pts[0][0], y: pts[0][1] }); await mouse("mousePressed", ...pts[0]);
  for (const q of pts.slice(1)) { await p.tick(); await mouse("mouseMoved", ...q); }
  await mouse("mouseReleased", ...pts.at(-1));
}
async function wheel(x, y, n, dir) { const p = new Pacer(); for (let i = 0; i < n; i++) { await p.tick(); await send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -100 * dir }); } }

const out = { startedAt: new Date().toISOString(), runs: [] };
try {
  for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const pg = l.find((t) => t.type === "page"); if (pg) { ws = new WebSocket(pg.webSocketDebuggerUrl); break; } } catch {} await sleep(200); }
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data), p = d.id && pending.get(d.id); if (p) { pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
  await send("Page.enable"); await send("Runtime.enable");
  out.chrome = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).Browser;
  await send("Page.navigate", { url: APP }); await sleep(1500);
  const datasets = [{ title: "FF 1k", goals: 1000 }, { title: "FF 5k", goals: 5000 }];
  // seed helper writes mode "mandala"; make these Free-form maps
  const src = seedSource.replace('mode: "mandala"', 'mode: "freeform"');
  const seed = await ev(`(${src})(${JSON.stringify(datasets)})`);
  console.log("seeded", JSON.stringify(seed));
  for (const cpu of [1, 4]) {
    await send("Emulation.setCPUThrottlingRate", { rate: cpu });
    for (const s of seed) {
      console.log(`== ${cpu}x / ${s.title}`);
      await send("Page.navigate", { url: "about:blank" }); await sleep(150);
      const t0 = Date.now();
      await send("Page.navigate", { url: `${APP}#/map/${s.mapId}` });
      let ok = false;
      for (let i = 0; i < 800; i++) { if (await ev(`document.querySelectorAll('.ff-card,.ff-block').length`).catch(() => 0) > 0) { ok = true; break; } await sleep(25); }
      const loadMs = Date.now() - t0;
      if (!ok) { out.runs.push({ cpu, dataset: s.title, error: "no render" }); continue; }
      await ev(`[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Dismiss').forEach(b=>b.click());window.__fr=[];(function l(t){window.__fr.push(t);requestAnimationFrame(l)})(performance.now())`);
      await sleep(400);
      const run = { cpu, dataset: s.title, goals: s.goals, loadMs, scenarios: [], dom: {} };
      run.dom.fit = await dom();
      run.scenarios.push(await measure("pan at fit view (~2 s)", () => pan(640, 450, 120, 120)));
      run.scenarios.push(await measure("wheel zoom in x12 (readable cards)", () => wheel(640, 450, 12, +1)));
      run.dom.zoomed = await dom();
      run.scenarios.push(await measure("wheel zoom in x28 more (deep)", () => wheel(640, 450, 28, +1)));
      run.dom.deep = await dom();
      run.scenarios.push(await measure("pan zoomed in (~2 s)", () => pan(640, 450, 120, 120)));
      run.dom.zoomedAfterPan = await dom();
      run.scenarios.push(await measure("wheel zoom out x40", () => wheel(640, 450, 40, -1)));
      run.dom.afterOut = await dom();
      out.runs.push(run);
      for (const sc of run.scenarios) console.log("  ", JSON.stringify(sc));
      console.log("   dom", JSON.stringify(run.dom), "load", loadMs);
      writeFileSync(OUT, JSON.stringify(out, null, 2));
    }
  }
} finally { writeFileSync(OUT, JSON.stringify(out, null, 2)); await cleanup(); }
process.exit(0);
