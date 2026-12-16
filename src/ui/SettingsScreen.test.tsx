// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { DexieRepository, HaradaDB } from "../data/dexieRepository";
import { clearError } from "../data/errorStore";
import { withWriteReporting } from "../data/reportingRepository";
import { resetPersistRequest } from "../data/persist";
import { createMap } from "../data/maps";
import type { Repository } from "../data/repository";

let n = 0;
let repo: Repository;
beforeEach(() => {
  window.location.hash = "#/settings";
  repo = new DexieRepository(new HaradaDB(`settings-test-${n++}`));
  clearError();
  resetPersistRequest();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("SettingsScreen", () => {
  it("refuses a garbage file and leaves data alone", async () => {
    await createMap(repo, "Keep me");
    render(<App repo={repo} />);
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(screen.getByLabelText("Backup file"), new File(["not json {"], "bad.json", { type: "application/json" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Import refused/);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await repo.listMaps()).map((m) => m.title)).toEqual(["Keep me"]);
  });

  it("confirms before replacing, then imports", async () => {
    const src = new DexieRepository(new HaradaDB(`settings-src-${n}`));
    await createMap(src, "From backup");
    const { buildBackup } = await import("../data/backup");
    const file = new File([JSON.stringify(await buildBackup(src))], "b.json", { type: "application/json" });
    await createMap(repo, "Old");
    render(<App repo={repo} />);
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(screen.getByLabelText("Backup file"), file);
    await screen.findByRole("dialog", { name: "Replace all data?" });
    expect((await repo.listMaps()).map((m) => m.title)).toEqual(["Old"]);
    await user.click(screen.getByRole("button", { name: "Replace" }));
    await waitFor(async () => expect((await repo.listMaps()).map((m) => m.title)).toEqual(["From backup"]));
  });

  it("shows persistence state, usage, and treats a denial neutrally", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      storage: {
        persisted: async () => false,
        persist: async () => false,
        estimate: async () => ({ usage: 2048, quota: 1024 * 1024 * 100 }),
      },
    });
    render(<App repo={repo} />);
    expect((await screen.findByTestId("storage-usage")).textContent).toMatch(/2 KB of 100\.0 MB/);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /request persistent storage/i }));
    expect((await screen.findByText(/declined for now/)).textContent).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("write failure banner", () => {
  it("shows a banner when a write fails", async () => {
    const failing = withWriteReporting({
      ...(repo as object),
      listMaps: async () => [],
      saveMap: async () => { throw new DOMException("full", "QuotaExceededError"); },
    } as unknown as Repository);
    window.location.hash = "#/";
    render(<App repo={failing} />);
    await expect(failing.saveMap({} as never)).rejects.toThrow();
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((a) => /Storage is full/.test(a.textContent ?? ""))).toBe(true);
    await userEvent.setup().click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/Storage is full/)).toBeNull();
  });

  it("requests persistence once, after the first successful save", async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal("navigator", { ...navigator, storage: { persist } });
    const wrapped = withWriteReporting(repo);
    expect(persist).not.toHaveBeenCalled();
    await createMap(wrapped, "a");
    await createMap(wrapped, "b");
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
