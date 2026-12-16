// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { UNDO_MS } from "./MapScreen";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import type { Goal, Map } from "../domain/types";

let n = 0;
let repo: DexieRepository;
const goal = (id: string, parentId: string | null, slot: number, extra: Partial<Goal> = {}): Goal => ({
  id, mapId: "m", parentId, text: id, slot, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1, ...extra,
});
const mk = (mode: Map["mode"]): Map => ({ id: "m", title: "T", mode, rootGoalId: "r", createdAt: 1, updatedAt: 1 });

async function seed(mode: Map["mode"], goals: Goal[]) {
  await repo.saveMap(mk(mode));
  await repo.saveGoals(goals);
  window.location.hash = "#/map/m";
}

beforeEach(() => {
  repo = new DexieRepository(new HaradaDB(`convert-test-${n++}`));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}) });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const openConvert = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  await user.click(await screen.findByRole("button", { name: "Map menu" }));
  await user.click(within(await screen.findByRole("dialog", { name: "Map menu" })).getByRole("button", { name }));
};

describe("Convert modes UI", () => {
  it("Mandala to Free-form: confirm states what is discarded, Cancel changes nothing", async () => {
    await seed("mandala", [goal("r", null, 0), goal("a", "r", 3, { done: true })]);
    render(<App repo={repo} />);
    const user = userEvent.setup();
    await openConvert(user, /convert to free-form/i);
    const dlg = await screen.findByRole("dialog", { name: "Convert to Free-form?" });
    expect(dlg.textContent).toMatch(/Slots are discarded/);
    await user.click(within(dlg).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await repo.getMap("m"))?.mode).toBe("mandala");
  });

  it("converts, shows the Undo toast on the Free-form screen, and Undo restores the exact prior state", async () => {
    const goals = [goal("r", null, 0), goal("a", "r", 3, { done: true }), goal("b", "r", 6)];
    await seed("mandala", goals);
    render(<App repo={repo} />);
    const user = userEvent.setup();
    await openConvert(user, /convert to free-form/i);
    await user.click(within(await screen.findByRole("dialog", { name: "Convert to Free-form?" })).getByRole("button", { name: "Convert" }));
    const toast = await screen.findByText("Converted to Free-form.");
    expect((await repo.getMap("m"))?.mode).toBe("freeform");
    // Free-form screen is showing (it has the Re-layout action in its menu)
    await user.click(screen.getByRole("button", { name: "Map menu" }));
    expect(await screen.findByRole("button", { name: "Re-layout" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(toast.isConnected).toBe(true);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await repo.getMap("m"))?.mode).toBe("mandala"));
    expect(await repo.getMap("m")).toEqual(mk("mandala"));
    const back = await repo.listGoals("m");
    for (const g of goals) expect(back.find((x) => x.id === g.id)).toMatchObject({ slot: g.slot, done: g.done, parentId: g.parentId });
    expect(screen.queryByText("Converted to Free-form.")).toBeNull();
    // Mandala screen again: menu offers Convert to Free-form
    await user.click(await screen.findByRole("button", { name: "Map menu" }));
    expect(await screen.findByRole("button", { name: /convert to free-form/i })).toBeTruthy();
  });

  it("Free-form to Mandala is refused with the offenders listed; tapping one selects it", async () => {
    const kids = Array.from({ length: 9 }, (_, i) => goal(`c${i}`, "r", i));
    await seed("freeform", [goal("r", null, 0, { text: "Root" }), ...kids]);
    render(<App repo={repo} />);
    const user = userEvent.setup();
    await openConvert(user, /convert to mandala/i);
    const dlg = await screen.findByRole("dialog", { name: "Cannot convert to Mandala" });
    expect(within(dlg).getByRole("button", { name: /Root\s*9 children/ })).toBeTruthy();
    expect((await repo.getMap("m"))?.mode).toBe("freeform");
    await user.click(within(dlg).getByRole("button", { name: /Root/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.querySelector(".ff-card.root.selected")).not.toBeNull());
    expect(screen.queryByText(/Converted to/)).toBeNull();
  });

  it("Free-form to Mandala: confirm, slots by angle, pins/collapse cleared, Undo restores", async () => {
    const goals = [
      goal("r", null, 0),
      goal("a", "r", 0, { pinned: true, x: 400, y: 0 }),
      goal("b", "r", 1, { collapsed: true }),
      goal("c", "b", 0),
    ];
    await seed("freeform", goals);
    render(<App repo={repo} />);
    const user = userEvent.setup();
    await openConvert(user, /convert to mandala/i);
    const dlg = await screen.findByRole("dialog", { name: "Convert to Mandala?" });
    expect(dlg.textContent).toMatch(/pins and collapsed/i);
    await user.click(within(dlg).getByRole("button", { name: "Convert" }));
    await screen.findByText("Converted to Mandala.");
    const after = await repo.listGoals("m");
    expect((await repo.getMap("m"))?.mode).toBe("mandala");
    expect(after.every((g) => !g.pinned && !g.collapsed)).toBe(true);
    expect(after.map((g) => g.text).sort()).toEqual(["a", "b", "c", "r"]);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await repo.getMap("m"))?.mode).toBe("freeform"));
    const back = await repo.listGoals("m");
    expect(back.find((g) => g.id === "a")).toMatchObject({ pinned: true, x: 400, y: 0, slot: 0 });
    expect(back.find((g) => g.id === "b")).toMatchObject({ collapsed: true, slot: 1 });
  });

  it("the Undo toast goes away by itself", async () => {
    await seed("mandala", [goal("r", null, 0)]);
    render(<App repo={repo} />);
    const user = userEvent.setup();
    await openConvert(user, /convert to free-form/i);
    // Shorten only the Undo timeout so the test need not wait 8 seconds.
    const real = window.setTimeout.bind(window);
    vi.spyOn(window, "setTimeout").mockImplementation(((fn: TimerHandler, ms?: number, ...a: unknown[]) =>
      real(fn, ms === UNDO_MS ? 50 : ms, ...a)) as typeof window.setTimeout);
    await user.click(within(await screen.findByRole("dialog", { name: "Convert to Free-form?" })).getByRole("button", { name: "Convert" }));
    await screen.findByText("Converted to Free-form.");
    await waitFor(() => expect(screen.queryByText("Converted to Free-form.")).toBeNull());
  });
});
