import { describe, expect, it } from "vitest";
import { flushWrites, registerWriteTracker } from "./flushWrites";

describe("flushWrites", () => {
  it("resolves when nothing is pending", async () => {
    await expect(flushWrites()).resolves.toBeUndefined();
  });
  it("waits for tracked writes, including ones that fail", async () => {
    let done = false;
    const p = new Promise<void>((r) => setTimeout(() => ((done = true), r()), 10));
    registerWriteTracker(p);
    registerWriteTracker(Promise.reject(new Error("quota")));
    await flushWrites();
    expect(done).toBe(true);
  });
});
