// Dev-only perf harness (NOT part of the production bundle). Node >= 22 (global WebSocket).
//
//   npm run build && npm run preview -- --port 5210 --strictPort &
//   node scripts/perf-measure.mjs [out.json]
//
// Launches headless Google Chrome with a throwaway profile, seeds ~1k and ~10k goal maps
// (scripts/seed-perf.mjs), then drives scripted pan / zoom with real input events over the
// DevTools protocol while a page-side requestAnimationFrame recorder logs frame times.
// Configs: desktop 1280x800, same at 4x CPU throttle, 375x812 touch (DPR 2.625), same at 4x.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedSource } from "./seed-perf.mjs";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const APP = process.env.APP_URL ?? "http://localhost:5210/";
const PORT = 9333;
const OUT = process.argv[2] ?? "perf-results.json";
const LONG_MS = 17.7;      // "long frame": > 16.7 ms plus 1 ms vsync jitter tolerance
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const configs = [
  { name: "desktop 1280x800, 1x CPU", w: 1280, h: 800, dpr: 1, touch: false, cpu: 1 },
  { name: "desktop 1280x800, 4x CPU", w: 1280, h: 800, dpr: 1, touch: false, cpu: 4 },
  { name: "phone 375x812 touch, 1x CPU", w: 375, h: 812, dpr: 2.625, touch: true, cpu: 1 },
  { name: "phone 375x812 touch, 4x CPU", w: 375, h: 812, dpr: 2.625, touch: true, cpu: 4 },
];
const SLOT_INDEX = [0, 1, 2, 3, 5, 6, 7, 8];
const datasets = [{ title: "Perf 1k", goals: 1000 }, { title: "Perf 10k", goals: 10000 }];

// ---- CDP ------------------------------------------------------------------
const profile = mkdtempSync(join(tmpdir(), "harada-perf-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--window-size=1280,800",
  "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows", "about:blank",
], { stdio: "ignore" });

async function cleanup() {
  try { chrome.kill("SIGKILL"); } catch { /* gone */ }
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
process.on("SIGINT", async () => { await cleanup(); process.exit(1); });

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

let ws, nextId = 1;
const pending = new Map();
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej, method }));
}
async function ev(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
}

// ---- page helpers -----------------------------------------------------------
const RECORDER = `if(!window.__fr){window.__fr=[];(function l(t){window.__fr.push(t);requestAnimationFrame(l)})(performance.now());}`;

async function loadMap(mapId) {
  await send("Page.navigate", { url: "about:blank" });
  await sleep(150);
  const t0 = Date.now();
  await send("Page.navigate", { url: `${APP}#/map/${mapId}` });
  for (let i = 0; i < 600; i++) {
    const n = await ev(`document.querySelectorAll('.stage .cell').length`).catch(() => 0);
    if (n > 0) break;
    await sleep(25);
  }
  const loadMs = Date.now() - t0;
  await ev(`[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Dismiss').forEach(b=>b.click())`);
  await ev(RECORDER);
  if (process.env.DBG) await ev(`window.__pe=[];for(const t of['pointerdown','pointerup','pointercancel','pointermove'])document.querySelector('.stage').addEventListener(t,e=>{window.__pe.push(t.slice(7,9)+e.pointerId+(t==='pointerdown'?'['+(e.target.className||e.target.tagName)+']':'')+(t==='pointermove'?'@'+e.clientX.toFixed(0)+','+e.clientY.toFixed(0):''))},true)`);
  await sleep(400);
  return loadMs;
}

/**
 * Page-side helper source: `dist(px,py)` = distance from a point to the nearest done/details button or the top bar
 * (Chrome retargets touches to nearby buttons, and those swallow pointerdown). `free` = dist >= 16.
 */
const FREE_SRC = `const B=[...document.querySelectorAll('[data-done-btn],[data-details-btn],.canvas-bar,.pwa-stack')].map(e=>e.getBoundingClientRect());
const dist=(px,py)=>{let m=1e9;for(const r of B){const dx=Math.max(r.left-px,0,px-r.right),dy=Math.max(r.top-py,0,py-r.bottom);const d=Math.hypot(dx,dy);if(d<m)m=d}return m};
const free=(px,py)=>dist(px,py)>=16;`;

const counts = () => ev(`(()=>{const s=document.querySelector('.stage');return{all:s.querySelectorAll('*').length,cells:s.querySelectorAll('.cell').length,blocks:s.querySelectorAll('.block').length}})()`);

/** Deepest present ancestor index <= k and its centre/size, in viewport coords. */
const probe = (path, k) => ev(`(()=>{const p=${JSON.stringify(path)};const s=document.querySelector('.stage').getBoundingClientRect();
  for(let j=${k};j>=0;j--){const e=document.querySelector('[data-key="g:'+p[j]+'"]');if(e){const r=e.getBoundingClientRect();
  return{j,x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,sx:s.left,sy:s.top,sw:s.width,sh:s.height}}}return null})()`);

const metricsNow = async () => {
  const { metrics } = await send("Performance.getMetrics");
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  return { task: m.TaskDuration, script: m.ScriptDuration, layout: m.LayoutDuration, style: m.RecalcStyleDuration };
};

function pct(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]; }

async function measure(label, fn) {
  const m0 = await metricsNow();
  const t0 = await ev("performance.now()");
  const extra = (await fn()) ?? {};
  const t1 = await ev("performance.now()");
  const m1 = await metricsNow();
  const frames = await ev(`window.__fr.filter(t=>t>=${t0}&&t<=${t1})`);
  const d = frames.slice(1).map((t, i) => t - frames[i]);
  const sorted = [...d].sort((a, b) => a - b);
  const span = frames.length > 1 ? frames.at(-1) - frames[0] : NaN;
  const wall = t1 - t0;
  return {
    label, frames: frames.length, wallMs: Math.round(wall),
    fps: +(((frames.length - 1) / span) * 1000).toFixed(1),
    p50: +pct(sorted, 0.5)?.toFixed(1), p95: +pct(sorted, 0.95)?.toFixed(1), max: +sorted.at(-1)?.toFixed(1),
    long: d.filter((x) => x > LONG_MS).length, over33: d.filter((x) => x > 33.4).length,
    busyPct: Math.round(((m1.task - m0.task) * 1000 / wall) * 100),
    scriptPct: Math.round(((m1.script - m0.script) * 1000 / wall) * 100),
    layoutStylePct: Math.round((((m1.layout - m0.layout) + (m1.style - m0.style)) * 1000 / wall) * 100),
    ...extra,
  };
}

// ---- input ------------------------------------------------------------------
class Pacer {
  constructor() { this.next = performance.now(); }
  async tick() { this.next += 16.7; const w = this.next - performance.now(); if (w > 0) await sleep(w); else this.next = performance.now(); }
}
const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });

/** One-finger / left-button drag along `points`, one point per frame. */
async function drag(cfg, points) {
  const pace = new Pacer();
  const [x0, y0] = points[0];
  if (cfg.touch) await touch("touchStart", [[x0, y0]]); else { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0, y: y0 }); await mouse("mousePressed", x0, y0); }
  for (const [x, y] of points.slice(1)) {
    await pace.tick();
    if (cfg.touch) await touch("touchMove", [[x, y]]); else await mouse("mouseMoved", x, y);
  }
  if (cfg.touch) await touch("touchEnd", []); else { const [x, y] = points.at(-1); await mouse("mouseReleased", x, y); }
}
const circle = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 4) - r, cy + r * Math.sin((i / n) * Math.PI * 4)]);

/** n frames of zoom around (x, y): wheel notches on desktop, a two-finger pinch on touch. dir=+1 in. */
async function zoomFrames(cfg, x, y, n, dir) {
  const pace = new Pacer();
  if (!cfg.touch) {
    for (let i = 0; i < n; i++) { await pace.tick(); await send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -100 * dir }); }
    return;
  }
  let left = n;
  // Fingers must land off the done/details buttons (those swallow pointerdown), so pick a free axis.
  const ang = await ev(`(()=>{${FREE_SRC}
    for(let a=0;a<180;a+=15){const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180);if(free(${x}-20*c,${y}-20*s)&&free(${x}+20*c,${y}+20*s))return a*Math.PI/180}return 0})()`);
  while (left > 0) {
    let d = dir > 0 ? 40 : 300;
    const at = (dd) => [[x - (dd / 2) * Math.cos(ang), y - (dd / 2) * Math.sin(ang)], [x + (dd / 2) * Math.cos(ang), y + (dd / 2) * Math.sin(ang)]];
    await touch("touchStart", at(d));
    for (let i = 0; i < 12 && left > 0; i++, left--) {
      await pace.tick();
      d = dir > 0 ? d * 1.16 : d / 1.16;
      if (d > 320 || d < 24) break;
      await touch("touchMove", at(d));
    }
    await touch("touchEnd", []);
  }
}

/** A point near (x, y) that is not on a done/details button (those swallow pointerdown). */
const freePoint = (x, y) => ev(`(()=>{${FREE_SRC}let best=[${x},${y}],bd=dist(${x},${y});if(bd>=24)return best;
  for(let r=10;r<=200;r+=10)for(let a=0;a<16;a++){const px=${x}+r*Math.cos(a*Math.PI/8),py=${y}+r*Math.sin(a*Math.PI/8);
  if(px>20&&py>90&&px<innerWidth-20&&py<innerHeight-20){const d=dist(px,py);if(d>bd){bd=d;best=[px,py];if(d>=24)return best}}}return best})()`);

/** Pan so the viewport point (px, py) moves to (tx, ty). Touch/mouse drags of <= 250 px. */
async function panBy(cfg, dx, dy, from0) {
  const from = await freePoint(from0[0], from0[1]);
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 250));
  for (let s = 0; s < steps; s++) {
    const sx = dx / steps, sy = dy / steps;
    const line = Array.from({ length: 11 }, (_, i) => [from[0] + (sx * i) / 10, from[1] + (sy * i) / 10]);
    await drag(cfg, line);
  }
}

// ---- scenarios ----------------------------------------------------------------
async function viewShift() {
  return ev(`(()=>{const e=document.querySelector('.stage .cell.center');const r=e.getBoundingClientRect();return[r.left,r.top,r.width]})()`);
}

async function runDataset(cfg, ds) {
  const loadMs = await loadMap(ds.mapId);
  let path = await ev(`(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('infinite-harada');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
    const all=await new Promise(res=>{const q=db.transaction('goals').objectStore('goals').getAll();q.onsuccess=()=>res(q.result)});db.close();
    const by=new Map(all.filter(g=>g.mapId==='${ds.mapId}').map(g=>[g.id,g]));let best=null,bd=-1;
    for(const g of by.values()){let d=0,c=g;while(c.parentId){c=by.get(c.parentId);d++}if(d>bd){bd=d;best=g}}
    const p=[];for(let c=best;c;c=c.parentId?by.get(c.parentId):null)p.unshift({id:c.id,slot:c.slot});return p})()`);
  const slots = path.map((q) => q.slot);
  path = path.map((q) => q.id);
  const st = await ev(`(()=>{const r=document.querySelector('.stage').getBoundingClientRect();return[r.left,r.top,r.width,r.height]})()`);
  const [sx, sy, sw, sh] = st;
  const mid = [sx + sw / 2, sy + sh / 2];
  if (process.env.EXP) {
    const ctr = await ev(`(()=>{const r=document.querySelector('.stage .cell.center').getBoundingClientRect();return[Math.round(r.left),Math.round(r.top),Math.round(r.width)]})()`);
    const show = async (l) => console.log("EXP", l, JSON.stringify(await ev(`(()=>{const r=document.querySelector('.stage .cell.center').getBoundingClientRect();return[Math.round(r.left),Math.round(r.top),Math.round(r.width)]})()`)));
    for (let i = 0; i < 3; i++) {
      const near = () => ev(`(()=>{const c=[...document.querySelectorAll('.stage [data-key]')].map(e=>{const r=e.getBoundingClientRect();return{k:e.dataset.key.slice(-4),x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),w:Math.round(r.width)}});return c.sort((a,b)=>Math.hypot(a.x-${mid[0]},a.y-${mid[1]})-Math.hypot(b.x-${mid[0]},b.y-${mid[1]})).slice(0,2)})()`);
      console.log("EXP before", i, JSON.stringify(await near()));
      await zoomFrames(cfg, mid[0], mid[1], 4, +1);
      console.log("EXP after ", i, JSON.stringify(await near()));
    }
    void ctr; return { scenarios: [], domByLevel: [] };
  }
  const out = { loadMs, depth: path.length - 1, scenarios: [], domByLevel: [] };
  out.domByLevel.push({ level: 0, ...(await counts()) });

  // 1. pan at fit view (start low in the centre cell, away from its corner buttons)
  const r = Math.min(sw, sh) * 0.15;
  const before = await viewShift();
  out.scenarios.push(await measure("pan, fit view (circles, ~2 s)", () => freePoint(mid[0] + r * 0.4, mid[1] + sh * 0.12).then(([fx, fy]) => drag(cfg, circle(fx, fy, r, 120)))));
  const after = await viewShift();
  out.scenarios.at(-1).viewMoved = Math.abs(after[0] - before[0]) + Math.abs(after[1] - before[1]) > 5 || after[2] !== before[2];
  // pan is a loop back to start; re-fit by reloading is unnecessary (circle x2 returns to start)

  // 2. zoom dive to the deepest goal, sampling DOM counts
  let events = 0, peak = { all: 0, cells: 0, blocks: 0 };
  out.scenarios.push(await measure(`zoom in to depth ${path.length - 1}`, async () => {
    for (let k = 1; k < path.length; k++) {
      for (let guard = 0; guard < 150; guard++) {
        const p = await probe(path, k);
        if (process.env.DBG) console.log('   dive', k, guard, JSON.stringify(p && { j: p.j, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w) }));
        if (process.env.DBG && guard === 12) console.log('   PE', JSON.stringify(await ev('window.__pe.filter(x=>!x.startsWith("mo")||Math.random()<0.15).slice(0,60)')));
        if (process.env.DBG && guard === 12) console.log('   STATE', JSON.stringify(await ev(`({lifted:document.querySelectorAll('.lifted,.dragging').length,dlg:document.querySelectorAll('dialog,[role=dialog],.sheet').length,active:document.activeElement.tagName+'.'+document.activeElement.className,ta:document.querySelectorAll('textarea,input').length})`)));
        if (process.env.DBG && guard === 12) { const sc = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(process.env.DBG, Buffer.from(sc.data, 'base64')); }
        if (!p) break;
        if (guard === 149) { out.diveAborted = { level: k, p }; break; }
        if (p.j === k && p.w >= Math.min(p.sw, p.sh) * 0.6) break;
        const cx = sx + sw / 2, cy = sy + sh / 2;
        // Where is the target? Present: its centre. Absent (off-screen): predict it from the deepest present ancestor.
        let tx = p.x, ty = p.y, cw = p.w;
        for (let m = p.j; m < k && p.j < k; m++) {
          const gi = SLOT_INDEX[slots[m + 1]];
          tx += ((gi % 3) - 1) * cw; ty += (Math.floor(gi / 3) - 1) * cw; cw *= 0.92 / 3;
        }
        if (Math.hypot(tx - cx, ty - cy) > 40 && cw < 1e5) {
          if (process.env.DBG) await ev('window.__pe.length=0');
          await panBy(cfg, cx - tx, cy - ty, [cx, cy]);
          if (process.env.DBG && guard > 3) console.log('   PANPE', JSON.stringify(await ev('window.__pe')));
          if (process.env.DBG) { const q = await probe(path, k); console.log('   panned', Math.round(cx - tx), Math.round(cy - ty), 'now', JSON.stringify(q && { j: q.j, x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.w) })); }
          continue;
        }
        if (process.env.DBG) await ev('window.__pe.length=0');
        await zoomFrames(cfg, cx, cy, cfg.touch ? 4 : 1, +1);
        if (process.env.DBG && guard < 4) { const q = await probe(path, k); console.log('   zoomed at', cx, cy, 'now', JSON.stringify(q && { x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.w) }), JSON.stringify(await ev('window.__pe'))); }
        events++;
        if (events % 6 === 0) { const c = await counts(); for (const key of Object.keys(peak)) peak[key] = Math.max(peak[key], c[key]); }
      }
      const c = await counts();
      out.domByLevel.push({ level: k, ...c });
      for (const key of Object.keys(peak)) peak[key] = Math.max(peak[key], c[key]);
    }
    return { events, peakDom: peak };
  }));

  // 3. pan at the deepest level
  out.scenarios.push(await measure("pan, deepest level (circles, ~2 s)", () => freePoint(mid[0] + r * 0.4, mid[1] + sh * 0.12).then(([fx, fy]) => drag(cfg, circle(fx, fy, r, 120)))));
  out.domByLevel.push({ level: "deepest after pan", ...(await counts()) });

  // 4. zoom back out
  out.scenarios.push(await measure("zoom out (same event count)", () => zoomFrames(cfg, mid[0], mid[1], Math.max(events, 20) * (cfg.touch ? 4 : 1), -1)));
  out.domByLevel.push({ level: "after zoom out", ...(await counts()) });
  return out;
}

// ---- main -----------------------------------------------------------------------
const results = { startedAt: new Date().toISOString(), chrome: null, seed: null, runs: [] };
try {
  ws = new WebSocket(await connect());
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    const p = d.id && pending.get(d.id);
    if (p) { pending.delete(d.id); d.error ? p.rej(new Error(`${p.method}: ${d.error.message}`)) : p.res(d.result); }
  };
  await send("Page.enable"); await send("Runtime.enable"); await send("Performance.enable");
  results.chrome = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).Browser;

  await send("Page.navigate", { url: APP });
  await sleep(1500);
  results.seed = await ev(`(${seedSource})(${JSON.stringify(datasets)})`);
  for (const ds of datasets) ds.mapId = results.seed.find((s) => s.title === ds.title).mapId;
  console.log("seeded", JSON.stringify(results.seed));

  for (const cfg of configs) {
    if (process.env.ONLY && !cfg.name.includes(process.env.ONLY)) continue;
    await send("Emulation.setDeviceMetricsOverride", { width: cfg.w, height: cfg.h, deviceScaleFactor: cfg.dpr, mobile: cfg.touch });
    await send("Emulation.setTouchEmulationEnabled", { enabled: cfg.touch, maxTouchPoints: 5 });
    await send("Emulation.setCPUThrottlingRate", { rate: cfg.cpu });
    for (const ds of datasets) {
      if (process.env.DS && ds.title !== process.env.DS) continue;
      console.log(`== ${cfg.name} / ${ds.title}`);
      const run = await runDataset(cfg, ds);
      // idle baseline once per config/dataset, after the scenarios
      run.idle = await measure("idle 1 s", () => sleep(1000));
      results.runs.push({ config: cfg.name, dataset: ds.title, ...run });
      for (const s of run.scenarios) console.log("  ", JSON.stringify(s));
      writeFileSync(OUT, JSON.stringify(results, null, 2));
    }
  }
  writeFileSync(OUT, JSON.stringify(results, null, 2));
  console.log("wrote", OUT);
} finally {
  await cleanup();
}
process.exit(0);
