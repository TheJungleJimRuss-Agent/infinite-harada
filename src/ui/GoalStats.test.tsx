// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import { addDays, dateKey, weekdayOf } from "../domain/dates";
import type { Goal } from "../domain/types";

let n = 0;
let db: HaradaDB;
let repo: DexieRepository;
const today = dateKey(new Date());
const ago = (k: number) => addDays(today, -k);
const goal = (id: string, parentId: string | null, slot: number): Goal => ({
  id, mapId: "m", parentId, text: id, slot, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1,
});
const ALL = [0, 1, 2, 3, 4, 5, 6];

const seed = async (goals: Goal[], weekdays: number[] = ALL) => {
  await repo.saveMap({ id: "m", title: "Life", mode: "mandala", rootGoalId: "r", createdAt: 1, updatedAt: 1 });
  await repo.saveGoals(goals);
  await repo.saveScheduleChange({ goalId: "r", from: ago(6), weekdays });
};
const check = (id: string, k: number) => repo.addDailyCheck({ goalId: id, date: ago(k) });
const dayLabel = (date: string) =>
  new Date(date + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
/** The calendar day button, paging months until it is shown. */
async function dayButton(user: ReturnType<typeof userEvent.setup>, date: string) {
  const re = new RegExp(`^${dayLabel(date)}:`);
  for (let i = 0; i < 3; i++) {
    const hit = screen.queryByRole("button", { name: re });
    if (hit) return hit;
    await user.click(screen.getByRole("button", { name: date > today ? "Next month" : "Previous month" }));
  }
  throw new Error("day not found");
}
const tile = (name: string) => within(screen.getByRole("group", { name }));

beforeEach(() => {
  db = new HaradaDB(`goalstats-ui-${n++}`);
  repo = new DexieRepository(db);
  window.location.hash = "#/stats/r";
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Goal statistics", () => {
  it("opens from the Statistics list and goes back", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0)]);
    const user = userEvent.setup();
    window.location.hash = "#/stats";
    render(<App repo={repo} />);
    await user.click(await screen.findByRole("link", { name: /^r/ }));
    await screen.findByRole("group", { name: "Best streak" });
    expect(window.location.hash).toBe("#/stats/r");
    await user.click(screen.getByRole("link", { name: "Back to Statistics" }));
    await screen.findByRole("region", { name: "Daily goals" });
  });

  it("editing a past day changes Streak and rates, and unchecking breaks the run again", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0), goal("b", "r", 1)]);
    for (const k of [6, 5, 4, 2, 1]) { await check("a", k); await check("b", k); }
    await check("a", 3);
    const user = userEvent.setup();
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    expect(tile("Current streak").getByText(/^2/)).toBeTruthy();
    expect(tile("Best streak").getByText(/^3/)).toBeTruthy();
    expect(tile("All time").getByText("83%")).toBeTruthy();
    await user.click(await dayButton(user, ago(3)));
    const panel = screen.getByRole("region", { name: `Checklist for ${dayLabel(ago(3))}` });
    await user.click(within(panel).getByRole("checkbox", { name: "b" }));
    await waitFor(() => expect(tile("Current streak").getByText(/^6/)).toBeTruthy());
    expect(tile("Best streak").getByText(/^6/)).toBeTruthy();
    expect(tile("All time").getByText("100%")).toBeTruthy();
    await waitFor(async () => expect(await repo.listDailyChecks("b")).toHaveLength(6));
    await user.click(within(panel).getByRole("checkbox", { name: "b" }));
    await waitFor(() => expect(tile("Current streak").getByText(/^2/)).toBeTruthy());
    expect(tile("Last 7 days").getByText("83%")).toBeTruthy();
  });

  it("rolls back a past-day toggle when the write fails", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0)]);
    vi.spyOn(repo, "addDailyCheck").mockRejectedValue(new Error("disk full"));
    const user = userEvent.setup();
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    await user.click(await dayButton(user, ago(2)));
    await user.click(screen.getByRole("checkbox", { name: "a" }));
    await screen.findByText(/disk full/);
    expect((screen.getByRole("checkbox", { name: "a" }) as HTMLInputElement).checked).toBe(false);
    expect(tile("Current streak").getByText(/^0/)).toBeTruthy();
  });

  it("hides Streak for a Date schedule but keeps rates", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0)]);
    await repo.saveScheduleChange({ goalId: "r", from: ago(6), weekdays: [], dates: [ago(2), today] });
    await check("a", 2);
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "All time" });
    expect(screen.queryByRole("group", { name: "Current streak" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Best streak" })).toBeNull();
    expect(tile("All time").getByText(/^100%/)).toBeTruthy();
  });

  it("locks not-due and future days with a reason", async () => {
    // due only on the weekday of two days ago: yesterday is not due
    await seed([goal("r", null, 0), goal("a", "r", 0)], [weekdayOf(ago(2))]);
    const user = userEvent.setup();
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    await user.click(await dayButton(user, ago(1)));
    expect(screen.getByText(/Not due on this day/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(`^${dayLabel(ago(1))}: not due`) })).toBeTruthy();

    await user.click(await dayButton(user, addDays(today, 1)));
    expect(screen.getByText(/Future days cannot be edited/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();

    await user.click(await dayButton(user, ago(2)));
    expect(screen.getByRole("checkbox", { name: "a" })).toBeTruthy();
  });

  it("shows a removed item in the breakdown and in the past day's checklist", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0)]);
    await db.removedItems.put({ goalId: "x", parentId: "r", text: "Floss", createdDate: ago(6), removedDate: ago(2) });
    for (const k of [6, 5]) await check("x", k);
    const user = userEvent.setup();
    render(<App repo={repo} />);
    const items = await screen.findByRole("region", { name: "Items" });
    const row = within(items).getByText("Floss").closest("li")!;
    expect(within(row).getByText("removed")).toBeTruthy();
    expect(within(row).getByText("4 required · 2 checked · 2 missed")).toBeTruthy();
    expect(within(items).getByText("a").closest("li")!.textContent).not.toMatch(/removed/);

    await user.click(await dayButton(user, ago(5)));
    expect((screen.getByRole("checkbox", { name: "Floss (removed)" }) as HTMLInputElement).checked).toBe(true);
    await user.click(await dayButton(user, ago(1)));
    expect(screen.queryByRole("checkbox", { name: /Floss/ })).toBeNull();
  });

  it("shows a nested Daily goal as a read-only item that links to its own detail", async () => {
    await seed([goal("r", null, 0), goal("n", "r", 0), goal("n1", "n", 0)]);
    await repo.saveScheduleChange({ goalId: "n", from: ago(6), weekdays: ALL });
    const user = userEvent.setup();
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    await user.click(await dayButton(user, ago(2)));
    const box = screen.getByRole("checkbox", { name: /^n \(done when/ }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    await user.click(screen.getByRole("link", { name: "n" }));
    await waitFor(() => expect(window.location.hash).toBe("#/stats/n"));
    await screen.findByRole("heading", { name: "n" });
  });

  it("labels calendar days by status", async () => {
    await seed([goal("r", null, 0), goal("a", "r", 0)]);
    await check("a", 1);
    render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    expect(screen.getByRole("button", { name: new RegExp(`^${dayLabel(ago(1))}: complete`) })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(`^${dayLabel(today)}: pending`) })).toBeTruthy();
  });
});
