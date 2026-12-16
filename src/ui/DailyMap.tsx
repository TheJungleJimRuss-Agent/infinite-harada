import { checklist, dayProgress, isItemChecked, scheduleAt, type DailySnapshot } from "../domain/daily";
import { childrenOf } from "../domain/tree";
import type { Goal, MapMode } from "../domain/types";
import { SLOT_INDEX } from "./viewMath";

/** How one goal behaves in today's picture: tap to check, derived from its own Checklist, or just context. */
type CellState =
  | { kind: "check"; checked: boolean }
  | { kind: "derived"; checked: number; total: number }
  | { kind: "context" };

interface Ctx {
  snap: DailySnapshot;
  today: string;
  mode: MapMode;
  onToggle: (id: string) => void;
}

const isDaily = (c: Ctx, id: string) => scheduleAt(c.snap.schedule, id, c.today)?.weekdays != null;

/** State of child `g` inside the ring of a goal whose Checklist belongs to `owner` (null = no Daily goal above). */
function childState(c: Ctx, g: Goal, owner: string | null): CellState {
  if (owner === null) return { kind: "context" };
  const item = checklist(c.snap, owner, c.today).find((i) => i.id === g.id);
  if (!item) return { kind: "context" };
  if (item.kind === "nested") {
    const p = dayProgress(c.snap, g.id, c.today);
    return { kind: "derived", checked: p.checked, total: p.total };
  }
  return { kind: "check", checked: isItemChecked(c.snap, item, c.today) };
}

function rootState(c: Ctx, root: Goal): CellState {
  const items = checklist(c.snap, root.id, c.today);
  if (items.length === 1 && items[0].kind === "self") return { kind: "check", checked: isItemChecked(c.snap, items[0], c.today) };
  const p = dayProgress(c.snap, root.id, c.today);
  return { kind: "derived", checked: p.checked, total: p.total };
}

/** `title` draws a block's centre again as a plain label (its tappable cell is the one in the parent ring). */
function Cell({ c, goal, state, center = false, title = false }: { c: Ctx; goal: Goal; state: CellState; center?: boolean; title?: boolean }) {
  const name = goal.text || "Untitled goal";
  const cls = `dm-cell${center ? " center" : ""} ${title ? "context" : state.kind}`;
  if (title) {
    return (
      <div className={cls}>
        <span className="dm-text">{name}</span>
        {state.kind === "derived" && <span className="dm-count">{state.checked}/{state.total}</span>}
      </div>
    );
  }
  if (state.kind === "check") {
    return (
      <button
        type="button" role="checkbox" aria-checked={state.checked} aria-label={name}
        className={`${cls}${state.checked ? " checked" : ""}`} onClick={() => c.onToggle(goal.id)}
      >
        <span className="dm-text">{name}</span>
        <span className="dm-tick" aria-hidden="true">{state.checked ? "✓" : ""}</span>
      </button>
    );
  }
  if (state.kind === "derived") {
    const done = state.total > 0 && state.checked === state.total;
    return (
      <div
        role="checkbox" aria-checked={done} aria-disabled="true" aria-label={`${name} (done when its checklist is done)`}
        className={`${cls}${done ? " checked" : ""}`}
      >
        <span className="dm-text">{name}</span>
        <span className="dm-count">{state.checked}/{state.total}</span>
      </div>
    );
  }
  return <div className={cls}><span className="dm-text">{name}</span></div>;
}

/** One Mandala block: `goal` in the centre, its children around it; sub-blocks follow for children with children. */
function MandalaBlock({ c, goal, centre, owner, sub = false }: { c: Ctx; goal: Goal; centre: CellState; owner: string | null; sub?: boolean }) {
  const kids = childrenOf(c.snap.goals, goal.id);
  const bySlot = new globalThis.Map(kids.map((k) => [k.slot, k]));
  const cells = Array.from({ length: 9 }, (_, i) => (i === 4 ? null : bySlot.get(SLOT_INDEX.indexOf(i))));
  const withKids = kids.filter((k) => c.snap.goals.some((g) => g.parentId === k.id));
  return (
    <div className="dm-block">
      <div className="dm-grid">
        {cells.map((k, i) => {
          if (i === 4) return <Cell key="centre" c={c} goal={goal} state={centre} center title={sub} />;
          if (!k) return <div key={i} className="dm-cell empty" aria-hidden="true" />;
          return <Cell key={k.id} c={c} goal={k} state={childState(c, k, owner)} />;
        })}
      </div>
      {withKids.length > 0 && (
        <div className="dm-subs">
          {withKids.map((k) => {
            const st = childState(c, k, owner);
            return <MandalaBlock key={k.id} c={c} goal={k} centre={st} sub owner={st.kind === "context" ? null : isDaily(c, k.id) ? k.id : owner} />;
          })}
        </div>
      )}
    </div>
  );
}

/** Free-form: an indented tree, each node a pill. */
function TreeNode({ c, goal, state, owner }: { c: Ctx; goal: Goal; state: CellState; owner: string | null }) {
  const kids = childrenOf(c.snap.goals, goal.id);
  return (
    <li>
      <Cell c={c} goal={goal} state={state} />
      {kids.length > 0 && (
        <ul className="dm-tree">
          {kids.map((k) => {
            const st = childState(c, k, owner);
            return <TreeNode key={k.id} c={c} goal={k} state={st} owner={st.kind === "context" ? null : isDaily(c, k.id) ? k.id : owner} />;
          })}
        </ul>
      )}
    </li>
  );
}

/** A Daily goal drawn as its own map for today: a Mandala for Mandala maps, a tree for Free-form maps. */
export function DailyMap({ snap, goal, today, mode, onToggle }: {
  snap: DailySnapshot; goal: Goal; today: string; mode: MapMode; onToggle: (id: string) => void;
}) {
  const c: Ctx = { snap, today, mode, onToggle };
  const centre = rootState(c, goal);
  if (mode === "freeform") {
    return <ul className="dm-tree root"><TreeNode c={c} goal={goal} state={centre} owner={goal.id} /></ul>;
  }
  return <MandalaBlock c={c} goal={goal} centre={centre} owner={goal.id} />;
}
