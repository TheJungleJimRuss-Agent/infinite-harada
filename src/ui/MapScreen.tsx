import { useCallback, useEffect, useRef, useState } from "react";
import type { Repository } from "../data/repository";
import type { MapMode } from "../domain/types";
import { CanvasScreen } from "./CanvasScreen";
import { FreeformCanvasScreen } from "./FreeformCanvasScreen";
import type { ConvertUndo } from "./useConvert";

/** How long the Undo toast stays after a Conversion. */
export const UNDO_MS = 8000;

/** Opens a map on the canvas that matches its Mode, and offers Undo after a Conversion. */
export function MapScreen({ repo, mapId }: { repo: Repository; mapId: string }) {
  const [mode, setMode] = useState<{ id: string; mode: MapMode; epoch: number } | null>(null);
  const [undo, setUndo] = useState<{ prior: ConvertUndo; to: MapMode; failed: boolean } | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    let live = true;
    setUndo(null);
    repo.getMap(mapId).then((m) => { if (live) setMode({ id: mapId, mode: m?.mode ?? "mandala", epoch: 0 }); })
      .catch(() => { if (live) setMode({ id: mapId, mode: "mandala", epoch: 0 }); });
    return () => { live = false; };
  }, [repo, mapId]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const converted = useCallback((prior: ConvertUndo, to: MapMode) => {
    setMode((m) => (m ? { ...m, mode: to, epoch: m.epoch + 1 } : m));
    setUndo({ prior, to, failed: false });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  }, []);
  const undoNow = () => {
    if (!undo) return;
    clearTimeout(timer.current);
    const { prior } = undo;
    repo.saveMapWithGoals(prior.map, prior.goals).then(
      () => { setUndo(null); setMode((m) => (m ? { ...m, mode: prior.map.mode, epoch: m.epoch + 1 } : m)); },
      () => setUndo((u) => (u ? { ...u, failed: true } : u)),
    );
  };

  if (!mode || mode.id !== mapId) return <main className="canvas-screen" />;
  const key = `${mapId}:${mode.epoch}`;
  return (
    <>
      {mode.mode === "freeform"
        ? <FreeformCanvasScreen key={key} repo={repo} mapId={mapId} onConverted={converted} />
        : <CanvasScreen key={key} repo={repo} mapId={mapId} onConverted={converted} />}
      {undo && (
        <div className="pwa-stack" aria-live="polite">
          <div className="pwa-toast" role="status">
            <span>{undo.failed ? "Could not undo the conversion." : `Converted to ${undo.to === "freeform" ? "Free-form" : "Mandala"}.`}</span>
            {!undo.failed && <button type="button" className="btn primary" onClick={undoNow}>Undo</button>}
            <button type="button" className="btn" onClick={() => setUndo(null)}>Dismiss</button>
          </div>
        </div>
      )}
    </>
  );
}
