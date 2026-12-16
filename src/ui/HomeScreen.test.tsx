// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import type { Repository } from "../data/repository";

let n = 0;
let repo: Repository;
beforeEach(() => {
  window.location.hash = "";
  repo = new DexieRepository(new HaradaDB(`ui-test-${n++}`));
});
afterEach(cleanup);

async function createViaUi(name: string) {
  const user = userEvent.setup();
  await user.click(screen.getAllByRole("button", { name: /create your first map|new map/i })[0]);
  await user.type(screen.getByLabelText("Map name"), name);
  await user.click(screen.getByRole("button", { name: "Create" }));
  await screen.findByText(name);
  return user;
}

describe("HomeScreen", () => {
  it("shows the empty state prompt with no maps", async () => {
    render(<App repo={repo} />);
    expect(await screen.findByText("Start your first map")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New map" })).toBeNull();
  });

  it("creates a map with a root goal", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    await createViaUi("Life 2027");
    expect(screen.queryByText("Start your first map")).toBeNull();
    const [map] = await repo.listMaps();
    expect(map.title).toBe("Life 2027");
    const goals = await repo.listGoals(map.id);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ id: map.rootGoalId, parentId: null });
  });

  it("renames a map from the long-press actions", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    const user = await createViaUi("Old name");
    fireEvent.contextMenu(screen.getByText("Old name"));
    await user.click(await screen.findByRole("button", { name: "Rename" }));
    const input = screen.getByLabelText("Map name");
    await user.clear(input);
    await user.type(input, "New name");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("New name");
    expect(screen.queryByText("Old name")).toBeNull();
    expect((await repo.listMaps())[0].title).toBe("New name");
  });

  it("opens the actions after a long press without navigating", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    await createViaUi("Held");
    const card = screen.getByText("Held").closest("button")!;
    fireEvent.pointerDown(card);
    await new Promise((r) => setTimeout(r, 600));
    fireEvent.pointerUp(card);
    fireEvent.click(card);
    expect(await screen.findByRole("button", { name: "Rename" })).toBeTruthy();
    expect(window.location.hash).not.toContain("/map/");
  });

  it("deletes only after confirming, and cancel keeps the map", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    const user = await createViaUi("Doomed");
    fireEvent.contextMenu(screen.getByText("Doomed"));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete map?" });
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Doomed")).toBeTruthy();
    expect(await repo.listMaps()).toHaveLength(1);

    fireEvent.contextMenu(screen.getByText("Doomed"));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const confirm2 = await screen.findByRole("dialog", { name: "Delete map?" });
    await user.click(within(confirm2).getByRole("button", { name: "Delete" }));
    await screen.findByText("Start your first map");
    expect(await repo.listMaps()).toHaveLength(0);
  });

  it("navigates home -> canvas -> back, and to settings", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    const user = await createViaUi("Navigable");
    await user.click(screen.getByText("Navigable"));
    await waitFor(() => expect(window.location.hash).toContain("/map/"));
    expect(await screen.findByRole("heading", { name: "Navigable" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByRole("button", { name: "New map" });
    await user.click(screen.getByRole("link", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeTruthy();
  });
});

describe("HomeScreen mode choice", () => {
  it("creates a Free-form map when chosen, and Mandala by default", async () => {
    render(<App repo={repo} />);
    await screen.findByText("Start your first map");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /create your first map/i }));
    expect((screen.getByLabelText("Mandala") as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByLabelText("Map name"), "Mind");
    await user.click(screen.getByLabelText("Free-form"));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await screen.findByText("Mind");
    expect(screen.getByText(/Free-form ·/)).toBeTruthy();
    const [map] = await repo.listMaps();
    expect(map.mode).toBe("freeform");
  });
});
