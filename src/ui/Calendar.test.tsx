// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import type { Goal } from "../domain/types";
import { CalendarScreen } from "./CalendarScreen";

let n = 0;
let repo: DexieRepository;
const goal = (id: string, parentId: string | null, extra: Partial<Goal> = {}): Goal => ({
  id, mapId: "m", parentId, text: id, slot: 0, x: 0, y: 0, done: false, notes: "", createdAt: new Date(2026, 0, 1).getTime(), updatedAt: 1, ...extra,
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 15, 12));
  repo = new DexieRepository(new HaradaDB(`calendar-ui-${n++}`));
  await repo.saveMap({ id: "m", title: "Life", mode: "mandala", rootGoalId: "r", createdAt: 1, updatedAt: 1 });
  await repo.saveGoals([
    goal("r", null), goal("Pay rent", "r", { dueDate: "2026-12-10" }),
    goal("Trip", "r"), goal("Pack", "Trip"), goal("Book", "Trip"),
    goal("Weekly", "r"),
  ]);
  await repo.saveScheduleChange({ goalId: "Trip", from: "2026-01-01", weekdays: [], dates: ["2026-12-10", "2026-12-20"] });
  await repo.saveScheduleChange({ goalId: "Weekly", from: "2026-01-01", weekdays: [0, 1, 2, 3, 4, 5, 6] });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const pick = async (user: ReturnType<typeof userEvent.setup>, day: string) =>
  user.click(await screen.findByRole("gridcell", { name: new RegExp(`^${day}`) }));

describe("CalendarScreen", () => {
  it("shows markers, ticks a due-date Goal, checks a past date late and refuses a future date", async () => {
    const user = userEvent.setup({ advanceTimers: () => {} });
    render(<CalendarScreen repo={repo} />);
    await waitFor(() => expect(screen.getByRole("gridcell", { name: /^Thursday, December 10, 2 goals, overdue or missed/ })).toBeTruthy());
    expect(screen.getByRole("gridcell", { name: /^Tuesday, December 15, nothing due/ }).className).toContain("today");
    expect(screen.queryByText("Weekly")).toBeNull(); // weekday Daily goals stay off the Calendar

    await pick(user, "Thursday, December 10");
    const panel = screen.getByRole("region", { name: /Goals on Thursday, December 10/ });
    expect(within(panel).getByText(/Overdue/)).toBeTruthy();
    expect(within(panel).getAllByText("Life")).toHaveLength(2); // Map label on both entries
    await user.click(within(panel).getByRole("checkbox", { name: /Pay rent/ }));
    await waitFor(async () => expect((await repo.getGoal("Pay rent"))?.done).toBe(true));
    expect(within(panel).queryByText(/Overdue/)).toBeNull();

    await user.click(within(panel).getByRole("checkbox", { name: "Pack" })); // late Check
    await waitFor(async () => expect(await repo.listDailyChecks("Pack")).toEqual([{ goalId: "Pack", date: "2026-12-10" }]));
    expect(within(panel).getByText(/1\/2/)).toBeTruthy();

    await pick(user, "Sunday, December 20");
    const future = screen.getByRole("region", { name: /Goals on Sunday, December 20/ });
    const box = within(future).getByRole("checkbox", { name: "Pack" }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    await user.click(box);
    expect(await repo.listDailyChecks("Pack")).toHaveLength(1);
  });

  it("adds a Goal from a day with a Date schedule of exactly that date, and refuses a full Mandala parent", async () => {
    const user = userEvent.setup({ advanceTimers: () => {} });
    render(<CalendarScreen repo={repo} />);
    await pick(user, "Wednesday, December 16");
    const panel = screen.getByRole("region", { name: /Goals on Wednesday, December 16/ });
    await user.click(within(panel).getByRole("button", { name: "Add goal" }));
    const dialog = screen.getByRole("dialog", { name: "Add goal" });
    expect((within(dialog).getByLabelText("Map") as HTMLSelectElement).value).toBe("m");
    expect((within(dialog).getByLabelText("Parent") as HTMLSelectElement).value).toBe("r"); // Root goal default
    await user.type(within(dialog).getByLabelText("Goal"), "Call mum");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(await within(panel).findByRole("group", { name: "Call mum" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const made = (await repo.listGoals("m")).find((g) => g.text === "Call mum")!;
    expect(made.parentId).toBe("r");
    expect(await repo.listSchedule(made.id)).toEqual([{ goalId: made.id, from: "2026-12-16", weekdays: [], dates: ["2026-12-16"] }]);

    // Fill the Root goal to 8 children, then try again.
    const kids = (await repo.listGoals("m")).filter((g) => g.parentId === "r");
    await repo.saveGoals(Array.from({ length: 8 - kids.length }, (_, i) => goal(`fill${i}`, "r", { slot: 100 + i })));
    cleanup();
    render(<CalendarScreen repo={repo} />);
    await pick(user, "Wednesday, December 16");
    await user.click(await screen.findByRole("button", { name: "Add goal" }));
    const d2 = screen.getByRole("dialog", { name: "Add goal" });
    await user.type(within(d2).getByLabelText("Goal"), "Too many");
    await user.click(within(d2).getByRole("button", { name: "Add" }));
    expect(within(d2).getByRole("alert").textContent).toMatch(/8/);
    expect((await repo.listGoals("m")).some((g) => g.text === "Too many")).toBe(false);
  });

  it("ticking the last due child completes its parent", async () => {
    await repo.saveGoals([goal("Solo", "r", { dueDate: "2026-12-15" })]);
    await repo.saveGoals([goal("Parent", "r", { slot: 3 }), goal("Kid", "Parent", { dueDate: "2026-12-15" })]);
    const user = userEvent.setup({ advanceTimers: () => {} });
    render(<CalendarScreen repo={repo} />);
    await pick(user, "Tuesday, December 15");
    const panel = screen.getByRole("region", { name: /Goals on Tuesday, December 15/ });
    await user.click(within(panel).getByRole("checkbox", { name: "Kid" }));
    await waitFor(async () => expect((await repo.getGoal("Parent"))?.done).toBe(true));
    expect((await repo.getGoal("Kid"))?.done).toBe(true);
  });
});
