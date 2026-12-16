import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "./id";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("returns a v4 UUID", () => expect(newId()).toMatch(UUID));
  it("works without crypto.randomUUID (insecure context)", () => {
    vi.stubGlobal("crypto", { getRandomValues: (a: Uint8Array) => { a.fill(7); return a; } });
    expect(newId()).toMatch(UUID);
  });
  it("works without any crypto", () => {
    vi.stubGlobal("crypto", undefined);
    expect(newId()).toMatch(UUID);
  });
});
