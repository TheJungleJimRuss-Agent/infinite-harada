// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import { createMap } from "../data/maps";
import { dateKey, addDays, weekdayOf } from "../domain/routines";
import { RoutinesEditor } from "./RoutinesEditor";
import { TodayScreen } from "./TodayScreen";

afterEach(cleanup);
let n = 0;
const fresh = () => new DexieRepository(new HaradaDB(`routines-ui-${++n}`));

describe("RoutinesEditor", () => {
  it("adds, edits and deletes a routine", async () => {
    const repo = fresh();
    const user = userEvent.setup();
    render(<RoutinesEditor repo={repo} goalId="g1" />);
    await user.click(screen.getByRole("button", { name: "Add routine" }));
    await user.type(screen.getByLabelText("Routine"), "Stretch");
    await user.keyboard("{Enter}");
    await screen.findByText("Stretch");
    expect((await repo.listRoutines("g1"))[0].weekdays).toHaveLength(7);

    await user.click(screen.getByRole("button", { name: "Edit routine Stretch" }));
    await user.click(screen.getByRole("button", { name: "Daily" })); // clear all
    await user.click(screen.getByRole("button", { name: "Monday" }));
    await user.click(screen.getByRole("button", { name: "Save routine" }));
    await screen.findByText("Mon");
    expect((await repo.listRoutines("g1"))[0].weekdays).toEqual([1]);

    await user.click(screen.getByRole("button", { name: "Delete routine Stretch" }));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await screen.findByRole("button", { name: "Add routine" });
    expect(await repo.listRoutines("g1")).toEqual([]);
  });
});

describe("TodayScreen", () => {
  it("lists only routines scheduled today, persists check-off, shows streak", async () => {
    const repo = fresh();
    const { map, goal } = await (async () => {
      const m = await createMap(repo, "Life");
      return { map: m, goal: (await repo.listGoals(m.id))[0] };
    })();
    const today = dateKey(new Date());
    const other = (weekdayOf(today) + 1) % 7;
    const base = { goalId: goal.id, createdAt: 1, updatedAt: 1 };
    await repo.saveRoutine({ ...base, id: "a", text: "Daily walk", weekdays: [0, 1, 2, 3, 4, 5, 6] });
    await repo.saveRoutine({ ...base, id: "b", text: "Other day only", weekdays: [other] });
    await repo.addCheck({ routineId: "a", date: addDays(today, -1) });

    const user = userEvent.setup();
    render(<TodayScreen repo={repo} />);
    const row = (await screen.findByText("Daily walk")).closest("label")!;
    expect(screen.queryByText("Other day only")).toBeNull();
    expect(within(row).getByText(/1-day streak/)).toBeTruthy();
    expect(screen.getAllByText(map.title)).toHaveLength(2);

    await user.click(within(row).getByRole("checkbox"));
    await screen.findByText(/2-day streak/);
    expect((await repo.listChecks("a")).some((c) => c.date === today)).toBe(true);

    cleanup();
    render(<TodayScreen repo={repo} />);
    const again = (await screen.findByText("Daily walk")).closest("label")!;
    expect((within(again).getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
  });

  it("shows an empty state", async () => {
    render(<TodayScreen repo={fresh()} />);
    await screen.findByText("Nothing scheduled today");
  });
});
