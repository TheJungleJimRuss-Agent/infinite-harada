import { useState, type ReactNode } from "react";
import type { Repository } from "../data/repository";
import { toFreeForm, toMandala, type ConvertOk, type Offender } from "../domain/convert";
import type { Goal, Map } from "../domain/types";
import { Dialog } from "./Dialog";

type Stage = { kind: "confirm"; plan: ConvertOk } | { kind: "refuse"; offenders: Offender[] };

/** The state to write back to undo a Conversion. */
export type ConvertUndo = ConvertOk["prior"];

const DISCARDS: Record<Map["mode"], string> = {
  // `mode` is the Mode being converted TO.
  freeform: "Slots are discarded. Goals keep their text, done state, dates, colors and notes, and Layout places each Goal's children around it in the same clockwise order.",
  mandala: "Positions, pins and collapsed Goals are discarded. Each Goal's children are assigned to Slots clockwise from the top, as they appear now.",
};

/**
 * Conversion flow shared by both Mode screens: `start()` checks the Map, then shows the confirm
 * dialog (what is discarded) or, for Free-form to Mandala with a Goal over 8 children, the
 * refusal list. Confirming writes the Map and Goals atomically and reports the prior state.
 */
export function useConvert({ repo, map, goals, onConverted, onJump, onError }: {
  repo: Repository; map: Map | null | undefined; goals: readonly Goal[];
  onConverted: (undo: ConvertUndo, to: Map["mode"]) => void;
  onJump?: (goalId: string) => void;
  onError?: (e: unknown) => void;
}): { start: () => void; target: "freeform" | "mandala"; dialogs: ReactNode } {
  const [stage, setStage] = useState<Stage | null>(null);
  const [busy, setBusy] = useState(false);
  const target = map?.mode === "freeform" ? "mandala" : "freeform";
  const label = target === "freeform" ? "Free-form" : "Mandala";

  const start = () => {
    if (!map) return;
    const now = Date.now();
    if (target === "freeform") { setStage({ kind: "confirm", plan: toFreeForm(map, goals, now) }); return; }
    const r = toMandala(map, goals, now);
    setStage(r.ok ? { kind: "confirm", plan: r } : { kind: "refuse", offenders: r.offenders });
  };
  const confirm = (plan: ConvertOk) => {
    if (busy) return;
    setBusy(true);
    repo.saveMapWithGoals(plan.map, plan.goals).then(
      () => { setBusy(false); setStage(null); onConverted(plan.prior, plan.map.mode); },
      (e) => { setBusy(false); setStage(null); onError?.(e); },
    );
  };
  const close = () => setStage(null);

  const dialogs = stage?.kind === "confirm" ? (
    <Dialog title={`Convert to ${label}?`} onClose={close}>
      <p>{DISCARDS[target]}</p>
      <p>You can undo this for a few seconds afterwards.</p>
      <div className="row">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => confirm(stage.plan)}>Convert</button>
      </div>
    </Dialog>
  ) : stage?.kind === "refuse" ? (
    <Dialog title="Cannot convert to Mandala" onClose={close}>
      <p>A Mandala allows at most 8 children per Goal. These Goals have more. Remove or merge some, then try again.</p>
      <ul className="stack offenders">
        {stage.offenders.map((o) => (
          <li key={o.id}>
            <button
              type="button" className="btn offender" disabled={!onJump}
              onClick={() => { close(); onJump?.(o.id); }}
            >
              <span className="offender-text">{o.text || "(untitled)"}</span> <span>{o.count} children</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="row"><button type="button" className="btn" onClick={close}>Close</button></div>
    </Dialog>
  ) : null;
  return { start, target, dialogs };
}
