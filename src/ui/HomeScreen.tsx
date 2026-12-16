import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Repository } from "../data/repository";
import { createMap, renameMap } from "../data/maps";
import type { Map, MapMode } from "../domain/types";
import { Dialog } from "./Dialog";
import { navigate, routeHref } from "./useRoute";

const LONG_PRESS_MS = 500;

type Modal =
  | { kind: "create" }
  | { kind: "actions"; map: Map }
  | { kind: "rename"; map: Map }
  | { kind: "delete"; map: Map };

function MapCard({ map, onOpen, onActions }: { map: Map; onOpen: () => void; onActions: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return (
    <button
      type="button"
      className="card"
      onPointerDown={() => {
        fired.current = false;
        cancel();
        timer.current = setTimeout(() => { fired.current = true; onActions(); }, LONG_PRESS_MS);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => { e.preventDefault(); cancel(); fired.current = true; onActions(); }}
      onClick={() => { if (fired.current) { fired.current = false; return; } onOpen(); }}
    >
      <span className="card-title">{map.title}</span>
      <span className="card-meta">{map.mode === "mandala" ? "Mandala" : "Free-form"} · {new Date(map.updatedAt).toLocaleDateString()}</span>
    </button>
  );
}

function TitleForm({ initial, submitLabel, onSubmit, onCancel, chooseMode }: {
  initial: string; submitLabel: string; onSubmit: (title: string, mode: MapMode) => void; onCancel: () => void;
  /** Show the Mandala / Free-form choice (new maps only). */
  chooseMode?: boolean;
}) {
  const [title, setTitle] = useState(initial);
  const [mode, setMode] = useState<MapMode>("mandala");
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(title, mode); };
  return (
    <form onSubmit={submit}>
      <label className="field">
        <span>Map name</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" />
      </label>
      {chooseMode && (
        <fieldset className="mode-choice">
          <legend>Mode</legend>
          <label><input type="radio" name="mode" value="mandala" checked={mode === "mandala"} onChange={() => setMode("mandala")} />Mandala</label>
          <label><input type="radio" name="mode" value="freeform" checked={mode === "freeform"} onChange={() => setMode("freeform")} />Free-form</label>
        </fieldset>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary">{submitLabel}</button>
      </div>
    </form>
  );
}

export function HomeScreen({ repo }: { repo: Repository }) {
  const [maps, setMaps] = useState<Map[] | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setModal(null), []);

  const reload = useCallback(async () => {
    const list = await repo.listMaps();
    setMaps(list.sort((a, b) => b.updatedAt - a.updatedAt));
  }, [repo]);

  useEffect(() => { reload().catch((e) => setError(String(e))); }, [reload]);

  const run = async (action: () => Promise<unknown>) => {
    try { await action(); setModal(null); await reload(); }
    catch (e) { setError(String(e)); }
  };

  return (
    <main className="screen">
      <header className="bar">
        <h1>InfiniteHarada</h1>
        <a className="btn today-link" href={routeHref.today}>Today</a>
        <a className="btn today-link" href={routeHref.calendar}>Calendar</a>
        <a className="btn today-link" href={routeHref.stats}>Stats</a>
        <a className="icon-btn" href={routeHref.settings} aria-label="Settings">⚙</a>
      </header>
      {error && <p role="alert" className="banner">Storage error: {error}</p>}
      {maps === null ? null : maps.length === 0 ? (
        <section className="empty">
          <p className="empty-title">Start your first map</p>
          <p>A map holds one big goal and everything that grows from it.</p>
          <button type="button" className="btn primary" onClick={() => setModal({ kind: "create" })}>Create your first map</button>
        </section>
      ) : (
        <ul className="grid">
          {maps.map((m) => (
            <li key={m.id}>
              <MapCard map={m} onOpen={() => navigate(routeHref.map(m.id))} onActions={() => setModal({ kind: "actions", map: m })} />
            </li>
          ))}
        </ul>
      )}
      {maps && maps.length > 0 && (
        <button type="button" className="fab" aria-label="New map" onClick={() => setModal({ kind: "create" })}>+</button>
      )}

      {modal?.kind === "create" && (
        <Dialog title="New map" onClose={close}>
          <TitleForm initial="" submitLabel="Create" chooseMode onCancel={close} onSubmit={(t, m) => run(() => createMap(repo, t, m))} />
        </Dialog>
      )}
      {modal?.kind === "actions" && (
        <Dialog title={modal.map.title} onClose={close}>
          <div className="stack">
            <button type="button" className="btn" onClick={() => setModal({ kind: "rename", map: modal.map })}>Rename</button>
            <button type="button" className="btn danger" onClick={() => setModal({ kind: "delete", map: modal.map })}>Delete</button>
            <button type="button" className="btn" onClick={close}>Cancel</button>
          </div>
        </Dialog>
      )}
      {modal?.kind === "rename" && (
        <Dialog title="Rename map" onClose={close}>
          <TitleForm initial={modal.map.title} submitLabel="Save" onCancel={close} onSubmit={(t) => run(() => renameMap(repo, modal.map, t))} />
        </Dialog>
      )}
      {modal?.kind === "delete" && (
        <Dialog title="Delete map?" onClose={close}>
          <p>"{modal.map.title}" and all its goals will be deleted. This cannot be undone.</p>
          <div className="row">
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button type="button" className="btn danger" onClick={() => run(() => repo.deleteMap(modal.map.id))}>Delete</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
