// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import { dateKey } from "../domain/dates";
import type { Goal, Map, ScheduleChange } from "../domain/types";
import { DetailsSheet } from "./DetailsSheet";
import { TodayScreen } from "./TodayScreen";

let n = 0;
let repo: DexieRepository;
const today = dateKey(new Date());
const goal = (id: string, parentId: string | null, slot: number, extra: Partial<Goal> = {}): Goal => ({
  id, mapId: "m", parentId, text: id, slot, x: 0, y: 0, done: false, notes: "", createdAt: 1, updatedAt: 1, ...extra,
});
const every = (goalId: string): ScheduleChange => ({ goalId, from: "2000-01-01", weekdays: [0, 1, 2, 3, 4, 5, 6] });
const seed = async (mode: Map["mode"], goals: Goal[], daily: string[]) => {
  await repo.saveMap({ id: "m", title: "Life", mode, rootGoalId: "r", createdAt: 1, updatedAt: 1 });
  await repo.saveGoals(goals);
  for (const id of daily) await repo.saveScheduleChange(every(id));
};

beforeEach(() => {
  repo = new DexieRepository(new HaradaDB(`daily-ui-${n++}`));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}) });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const base = goal("g1", null, 0);

describe("DetailsSheet Daily", () => {
  it("toggling Daily on writes a schedule change from today with every day; off writes an off change", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today, schedule: [], onSchedule }} />);
    expect(screen.queryByRole("group", { name: "Days" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Daily goal" }));
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(7);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: today, weekdays: [0, 1, 2, 3, 4, 5, 6] });

    onSchedule.mockClear();
    rerender(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today, schedule: [every("g1")], onSchedule }} />);
    expect((screen.getByRole("checkbox", { name: "Daily goal" }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: "Daily goal" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: today, weekdays: null });
  });

  it("saving without a Daily change writes nothing", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today, schedule: [every("g1")], onSchedule }} />);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).not.toHaveBeenCalled();
  });

  it("keeps at least one weekday and saves the chosen ones", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today, schedule: [every("g1")], onSchedule }} />);
    for (const d of ["Sunday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Monday"]) await user.click(screen.getByRole("button", { name: d }));
    expect(screen.getByRole("button", { name: "Monday" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: today, weekdays: [1] });
  });

  it("turning Daily back on resumes the last weekdays", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    const log: ScheduleChange[] = [
      { goalId: "g1", from: "2000-01-01", weekdays: [1, 3] }, { goalId: "g1", from: "2000-02-01", weekdays: null },
    ];
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today, schedule: log, onSchedule }} />);
    await user.click(screen.getByRole("checkbox", { name: "Daily goal" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: today, weekdays: [1, 3] });
  });
});

describe("DetailsSheet Date schedule", () => {
  it("switches to specific dates, multi-selects across months and writes a Date schedule from today", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today: "2026-12-16", schedule: [], onSchedule }} />);
    await user.click(screen.getByRole("checkbox", { name: "Daily goal" }));
    await user.click(screen.getByRole("radio", { name: "Specific dates" }));
    expect(screen.queryByRole("group", { name: "Days" })).toBeNull();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "2026-12-20" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "2027-01-03" }));
    await user.click(screen.getByRole("button", { name: "Remove 2026-12-20" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "2026-12-24" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: "2026-12-16", weekdays: [], dates: ["2026-12-24", "2027-01-03"] });
  });

  it("reopens a Date schedule in dates mode, and switching back to weekdays writes a weekday entry", async () => {
    const onSchedule = vi.fn();
    const user = userEvent.setup();
    const log: ScheduleChange[] = [{ goalId: "g1", from: "2026-12-01", weekdays: [], dates: ["2026-12-20"] }];
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} daily={{ today: "2026-12-16", schedule: log, onSchedule }} />);
    expect(screen.getByRole("radio", { name: "Specific dates" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "2026-12-20" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "Weekdays" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSchedule).toHaveBeenCalledWith({ goalId: "g1", from: "2026-12-16", weekdays: [0, 1, 2, 3, 4, 5, 6] });
  });
});

describe("Today", () => {
  it("shows a Date-scheduled goal on its date with its Checklist and not on other dates", async () => {
    await seed("mandala", [goal("r", null, 0, { text: "Plan" }), goal("a", "r", 0, { text: "Book" })], []);
    await repo.saveGoals([goal("q", null, 1, { text: "Other day" })]);
    await repo.saveScheduleChange({ goalId: "r", from: "2000-01-01", weekdays: [], dates: [today] });
    await repo.saveScheduleChange({ goalId: "q", from: "2000-01-01", weekdays: [], dates: ["2000-02-02"] });
    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const group = await screen.findByRole("group", { name: "Plan" });
    expect(screen.queryByRole("group", { name: "Other day" })).toBeNull();
    await user.click(within(group).getByRole("checkbox", { name: "Book" }));
    await waitFor(async () => expect(await repo.listDailyChecks("a")).toEqual([{ goalId: "a", date: today }]));
  });

  it("lists due Daily goals by Map and checks an item with one tap, persisting it", async () => {
    await seed("mandala", [goal("r", null, 0, { text: "Morning" }), goal("a", "r", 0, { text: "Stretch" }), goal("b", "r", 1, { text: "Water" })], ["r"]);
    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const group = await screen.findByRole("group", { name: "Morning" });
    expect(screen.getByRole("region", { name: "Life" })).toBeTruthy();
    expect(within(group).getByText("0/2", { selector: ".today-count" })).toBeTruthy();
    await user.click(within(group).getByRole("checkbox", { name: "Stretch" }));
    await within(group).findByText("1/2", { selector: ".today-count" });
    await waitFor(async () => expect(await repo.listDailyChecks("a")).toEqual([{ goalId: "a", date: today }]));
    await user.click(within(group).getByRole("checkbox", { name: "Stretch" }));
    await within(group).findByText("0/2", { selector: ".today-count" });
    await waitFor(async () => expect(await repo.listDailyChecks("a")).toEqual([]));
  });

  it("rolls back an optimistic check when the write fails", async () => {
    await seed("mandala", [goal("r", null, 0), goal("a", "r", 0)], ["r"]);
    vi.spyOn(repo, "addDailyCheck").mockRejectedValue(new Error("disk full"));
    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const box = await screen.findByRole("checkbox", { name: "a" });
    await user.click(box);
    await screen.findByText(/disk full/);
    expect(screen.getByRole("checkbox", { name: "a" }).getAttribute("aria-checked")).toBe("false");
  });

  it("shows a nested Daily goal as a read-only derived cell with its own mandala below, all levels visible", async () => {
    await seed("mandala", [
      goal("r", null, 0, { text: "Morning" }), goal("n", "r", 0, { text: "Evening" }), goal("o", "r", 1, { text: "Plain" }),
      goal("n1", "n", 0, { text: "Teeth" }),
    ], ["r", "n"]);
    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const group = await screen.findByRole("group", { name: "Morning" });
    expect(within(group).getByText("0/2", { selector: ".today-count" })).toBeTruthy();
    const derived = within(group).getByRole("checkbox", { name: /Evening/ });
    expect(derived.getAttribute("aria-disabled")).toBe("true");
    expect(derived.getAttribute("aria-checked")).toBe("false");
    await user.click(within(group).getByRole("checkbox", { name: "Teeth" }));
    await waitFor(() => expect(within(group).getByRole("checkbox", { name: /Evening/ }).getAttribute("aria-checked")).toBe("true"));
    expect(within(group).getByText("1/2", { selector: ".today-count" })).toBeTruthy();
  });

  it("draws a Free-form goal as a tree and a Mandala goal as a 3x3 grid", async () => {
    await seed("freeform", [goal("r", null, 0, { text: "Morning" }), goal("a", "r", 0, { text: "Stretch" }), goal("a1", "a", 0, { text: "Hamstrings" })], ["r"]);
    const { container } = render(<TodayScreen repo={repo} />);
    const group = await screen.findByRole("group", { name: "Morning" });
    expect(container.querySelector(".dm-tree")).toBeTruthy();
    expect(container.querySelector(".dm-grid")).toBeNull();
    expect(within(group).getByText("Hamstrings")).toBeTruthy(); // below a plain item: shown for context, not checkable
    expect(within(group).queryByRole("checkbox", { name: "Hamstrings" })).toBeNull();
    cleanup();
    await repo.saveMap({ id: "m", title: "Life", mode: "mandala", rootGoalId: "r", createdAt: 1, updatedAt: 1 });
    const again = render(<TodayScreen repo={repo} />);
    await screen.findByRole("group", { name: "Morning" });
    expect(again.container.querySelector(".dm-grid")?.children).toHaveLength(9);
  });

  it("treats a Daily goal without children as a single checkbox, and omits goals not due", async () => {
    await seed("mandala", [goal("r", null, 0, { text: "Meditate" })], ["r"]);
    await repo.saveGoals([goal("z", null, 0, { text: "Never due" })]);
    await repo.saveScheduleChange({ goalId: "z", from: "2000-01-01", weekdays: [(new Date().getDay() + 1) % 7] });
    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const group = await screen.findByRole("group", { name: "Meditate" });
    expect(screen.queryByRole("group", { name: "Never due" })).toBeNull();
    await user.click(within(group).getByRole("checkbox", { name: "Meditate" }));
    await waitFor(async () => expect(await repo.listDailyChecks("r")).toHaveLength(1));
    expect(within(group).getByText("1/1", { selector: ".today-count" })).toBeTruthy();
  });

  it("shows an empty state", async () => {
    render(<TodayScreen repo={repo} />);
    await screen.findByText("Nothing due today");
  });
});

describe("Canvas cards", () => {
  for (const mode of ["mandala", "freeform"] as const) {
    it(`${mode}: children of a Daily goal show today's check and the Daily goal shows checked/total`, async () => {
      await seed(mode, [goal("r", null, 0), goal("a", "r", 0), goal("b", "r", 1)], ["r"]);
      window.location.hash = "#/map/m";
      const user = userEvent.setup();
      render(<App repo={repo} />);
      const check = await screen.findByRole("button", { name: 'Check "a" for today' });
      expect(screen.queryByRole("button", { name: 'Mark "a" done' })).toBeNull();
      expect(screen.getByText("0/2")).toBeTruthy();
      await user.click(check);
      await screen.findByRole("button", { name: 'Uncheck "a" for today' });
      expect(screen.getByText("1/2")).toBeTruthy();
      await waitFor(async () => expect(await repo.listDailyChecks("a")).toHaveLength(1));
      expect((await repo.getGoal("a"))?.done).toBe(false);
    });
  }

  it("ancestors ignore a Daily goal when nothing is due and count it once today's requirement is met", async () => {
    await seed("mandala", [goal("r", null, 0), goal("d", "r", 0), goal("d1", "d", 0), goal("p", "r", 1, { done: true })], ["d"]);
    await repo.saveScheduleChange({ goalId: "d", from: "2000-01-01", weekdays: [(new Date().getDay() + 1) % 7] });
    window.location.hash = "#/map/m";
    render(<App repo={repo} />);
    await screen.findByRole("button", { name: 'Mark "p" not done' });
    expect(screen.getByText("1/1")).toBeTruthy(); // only p counts for r; d is not due
  });
});

describe("Statistics", () => {
  it("shows the empty state without Daily goals", async () => {
    await seed("mandala", [goal("r", null, 0)], []);
    window.location.hash = "#/stats";
    render(<App repo={repo} />);
    await screen.findByText("Mark a goal as Daily to see statistics");
  });

  it("renders the overview from seeded data and updates after a check on Today", async () => {
    await seed("mandala", [goal("r", null, 0, { text: "Morning" }), goal("a", "r", 0, { text: "Stretch" })], ["r"]);
    const user = userEvent.setup();
    window.location.hash = "#/stats";
    const { unmount } = render(<App repo={repo} />);
    await screen.findByRole("group", { name: "Current streak" });
    expect(within(screen.getByRole("group", { name: "Current streak" })).getByText(/^0/)).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "All time" })).getByText("0%")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: /: 0% done/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("img").length).toBe(53 * 7);
    const list = screen.getByRole("region", { name: "Daily goals" });
    expect(within(list).getByText("Morning")).toBeTruthy();
    expect(within(list).getByText("Life")).toBeTruthy();
    unmount();

    window.location.hash = "#/today";
    const t = render(<App repo={repo} />);
    await user.click(await screen.findByRole("checkbox", { name: "Stretch" }));
    await waitFor(async () => expect(await repo.listDailyChecks("a")).toHaveLength(1));
    t.unmount();

    window.location.hash = "#/stats";
    render(<App repo={repo} />);
    const streak = await screen.findByRole("group", { name: "Current streak" });
    await waitFor(() => expect(within(streak).getByText(/^1/)).toBeTruthy());
    expect(within(screen.getByRole("group", { name: "Best streak" })).getByText(/^1/)).toBeTruthy();
    expect(screen.getAllByRole("img", { name: /100% done/ }).length).toBeGreaterThan(0);
    expect(within(screen.getByRole("region", { name: "Daily goals" })).getByText("1", { selector: "b" })).toBeTruthy();
  });
});
