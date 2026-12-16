// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import type { Goal } from "../domain/types";
import { DetailsSheet } from "./DetailsSheet";

afterEach(cleanup);

const base: Goal = {
  id: "g1", mapId: "m1", parentId: null, text: "Run a marathon", slot: 0, x: 0, y: 0,
  done: false, notes: "", createdAt: 1, updatedAt: 1,
};

describe("DetailsSheet", () => {
  it("saves notes, due date and color through the repository and they persist", async () => {
    const repo = new DexieRepository(new HaradaDB("sheet-test-1"));
    await repo.saveGoal(base);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={(g) => void repo.saveGoals([g])} onClose={onClose} />);

    await user.type(screen.getByLabelText("Notes"), "Train 4x a week");
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2027-05-01" } });
    await user.click(screen.getByRole("radio", { name: "Mint" }));
    expect(screen.getByRole("radio", { name: "Mint" }).getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onClose).toHaveBeenCalled();
    await vi.waitFor(async () => {
      const saved = await repo.getGoal("g1");
      expect(saved?.notes).toBe("Train 4x a week");
      expect(saved?.dueDate).toBe("2027-05-01");
      expect(saved?.color).toBe("mint");
    });
  });

  it("clears the due date and color", async () => {
    const goal = { ...base, dueDate: "2020-01-01", color: "rose", notes: "x" };
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={goal} onSave={onSave} onClose={() => {}} />);
    expect((screen.getByLabelText("Due date") as HTMLInputElement).value).toBe("2020-01-01");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(screen.getByRole("radio", { name: "No fill" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    const saved = onSave.mock.calls[0][0] as Goal;
    expect("dueDate" in saved).toBe(false);
    expect("color" in saved).toBe(false);
    expect(saved.notes).toBe("x");
  });

  it("discards edits on Cancel", async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={onSave} onClose={() => {}} />);
    await user.type(screen.getByLabelText("Notes"), "nope");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("deletes only after a confirmation that names the sub-goals", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} onDelete={onDelete} deleteCount={4} />);
    await user.click(screen.getByRole("button", { name: "Delete goal" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("3 sub-goals");
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("offers no delete without onDelete", () => {
    render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Delete goal" })).toBeNull();
  });

  it("offers Unpin only when an unpin handler is given", async () => {
    const onUnpin = vi.fn(), onClose = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<DetailsSheet goal={base} onSave={() => {}} onClose={onClose} />);
    expect(screen.queryByRole("button", { name: "Unpin" })).toBeNull();
    rerender(<DetailsSheet goal={base} onSave={() => {}} onClose={onClose} onUnpin={onUnpin} />);
    await user.click(screen.getByRole("button", { name: "Unpin" }));
    expect(onUnpin).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("offers Collapse / Expand only when a toggle is given", async () => {
    const toggle = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Collapse" })).toBeNull();
    rerender(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} onToggleCollapse={toggle} />);
    await user.click(screen.getByRole("button", { name: "Collapse" }));
    expect(toggle).toHaveBeenCalledTimes(1);
    rerender(<DetailsSheet goal={{ ...base, collapsed: true }} onSave={() => {}} onClose={() => {}} onToggleCollapse={toggle} />);
    expect(screen.getByRole("button", { name: "Expand" })).toBeTruthy();
  });
});

describe("DetailsSheet focus", () => {
  it("keeps focus in Notes when the parent re-renders with a new onClose (soft keyboard resize)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} />);
    const notes = screen.getByLabelText("Notes");
    await user.click(notes);
    await user.type(notes, "ab");
    rerender(<DetailsSheet goal={base} onSave={() => {}} onClose={() => {}} />);
    expect(document.activeElement).toBe(notes);
  });
});
