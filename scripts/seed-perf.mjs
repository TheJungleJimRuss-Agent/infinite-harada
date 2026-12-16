// Dev-only perf seeding (NOT part of the production bundle).
//
// `seedInPage` is self-contained: perf-measure.mjs serializes it with Function#toString
// and evaluates it inside the running app page (the app must have loaded once so Dexie
// created the 'infinite-harada' IndexedDB). It writes maps + goals with raw IndexedDB
// into the Dexie schema from src/data/dexieRepository.ts (stores: maps, goals).
//
// Tree: random attachment, each goal has up to 8 children with unique slots 0-7.
// ~30% of goals done, ~25% coloured, short realistic text. PRNG is seeded (reproducible).

export async function seedInPage(specs, dbName = "infinite-harada") {
  let a = 0x9e3779b9;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const verbs = ["Build", "Ship", "Learn", "Practice", "Read", "Write", "Plan", "Review", "Improve", "Track", "Cut", "Call", "Run", "Cook", "Save"];
  const nouns = ["morning routine", "sleep schedule", "budget", "side project", "Spanish", "bench press", "5k pace", "portfolio", "reading list", "meal prep", "savings goal", "team feedback", "weekly review", "garden", "guitar", "thesis outline", "inbox zero", "mobility", "network", "journal"];
  const colors = ["lavender", "lime", "mint", "peach", "pink", "rose", "sand", "sky"];
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const maps = [], goals = [], summary = [];
  for (const spec of specs) {
    const now = Date.now();
    const mapId = crypto.randomUUID(), rootId = crypto.randomUUID();
    maps.push({ id: mapId, title: spec.title, mode: "mandala", rootGoalId: rootId, createdAt: now, updatedAt: now });
    const make = (id, parentId, slot, text) => ({
      id, mapId, parentId, text, slot, x: 0, y: 0,
      done: parentId !== null && rnd() < 0.3, notes: "",
      ...(parentId !== null && rnd() < 0.25 ? { color: pick(colors) } : {}),
      createdAt: now, updatedAt: now,
    });
    const nodes = [make(rootId, null, 0, "Become the best version of me")];
    const depth = new Map([[rootId, 0]]);
    const freeSlots = new Map([[rootId, [0, 1, 2, 3, 4, 5, 6, 7]]]);
    const open = [rootId]; // goals that still have a free slot
    let maxDepth = 0;
    while (nodes.length < spec.goals) {
      const oi = Math.floor(rnd() * open.length);
      const pid = open[oi];
      const slots = freeSlots.get(pid);
      const slot = slots.splice(Math.floor(rnd() * slots.length), 1)[0];
      if (slots.length === 0) { open[oi] = open[open.length - 1]; open.pop(); }
      const id = crypto.randomUUID();
      const d = depth.get(pid) + 1;
      depth.set(id, d);
      if (d > maxDepth) maxDepth = d;
      nodes.push(make(id, pid, slot, `${pick(verbs)} ${pick(nouns)}`));
      freeSlots.set(id, [0, 1, 2, 3, 4, 5, 6, 7]);
      open.push(id);
    }
    for (const n of nodes) goals.push(n);
    summary.push({ title: spec.title, mapId, rootId, goals: nodes.length, maxDepth });
  }

  const db = await new Promise((res, rej) => {
    const r = indexedDB.open(dbName);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  await new Promise((res, rej) => {
    const tx = db.transaction(["maps", "goals"], "readwrite");
    for (const m of maps) tx.objectStore("maps").put(m);
    for (const g of goals) tx.objectStore("goals").put(g);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
  db.close();
  return summary;
}

/** Source text to evaluate in the page: `(${seedSource})(specs)`. */
export const seedSource = seedInPage.toString();
