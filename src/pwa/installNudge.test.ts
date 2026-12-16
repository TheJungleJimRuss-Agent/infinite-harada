import { beforeEach, describe, expect, it } from "vitest";
import {
  DISMISS_KEY,
  DISMISS_DAYS,
  isDismissed,
  dismiss,
  isIosSafari,
  isStandalone,
  nudgeKind,
} from "./installNudge";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Mobile Safari/537.36";

function memStore(): Pick<Storage, "getItem" | "setItem"> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe("isIosSafari", () => {
  it("detects iPhone Safari", () => expect(isIosSafari(IPHONE_SAFARI, 5)).toBe(true));
  it("rejects iOS Chrome (CriOS)", () => expect(isIosSafari(IPHONE_CHROME, 5)).toBe(false));
  it("rejects Android Chrome", () => expect(isIosSafari(ANDROID_CHROME, 5)).toBe(false));
  it("detects iPadOS reporting a Mac UA via touch points", () => {
    expect(isIosSafari(IPAD_DESKTOP_UA, 5)).toBe(true);
    expect(isIosSafari(IPAD_DESKTOP_UA, 0)).toBe(false);
  });
});

describe("isStandalone", () => {
  it("true for display-mode standalone", () => expect(isStandalone(true, undefined)).toBe(true));
  it("true for iOS navigator.standalone", () => expect(isStandalone(false, true)).toBe(true));
  it("false otherwise", () => expect(isStandalone(false, undefined)).toBe(false));
});

describe("dismissal", () => {
  let store: ReturnType<typeof memStore>;
  beforeEach(() => (store = memStore()));

  it("is not dismissed by default", () => expect(isDismissed(store, 1000)).toBe(false));
  it("remembers a dismissal", () => {
    dismiss(store, 1000);
    expect(store.getItem(DISMISS_KEY)).not.toBeNull();
    expect(isDismissed(store, 1000)).toBe(true);
  });
  it("expires after the dismissal window", () => {
    dismiss(store, 1000);
    expect(isDismissed(store, 1000 + DISMISS_DAYS * 86_400_000 - 1)).toBe(true);
    expect(isDismissed(store, 1000 + DISMISS_DAYS * 86_400_000 + 1)).toBe(false);
  });
  it("tolerates garbage and a throwing store", () => {
    store.setItem(DISMISS_KEY, "nope");
    expect(isDismissed(store, 1)).toBe(false);
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(isDismissed(bad, 1)).toBe(false);
    expect(() => dismiss(bad, 1)).not.toThrow();
  });
});

describe("nudgeKind", () => {
  const base = { standalone: false, dismissed: false, iosSafari: false, hasPrompt: false };
  it("none when standalone", () => expect(nudgeKind({ ...base, standalone: true, iosSafari: true })).toBe("none"));
  it("none when dismissed", () => expect(nudgeKind({ ...base, dismissed: true, hasPrompt: true })).toBe("none"));
  it("ios on iOS Safari", () => expect(nudgeKind({ ...base, iosSafari: true })).toBe("ios"));
  it("install when a prompt was captured", () => expect(nudgeKind({ ...base, hasPrompt: true })).toBe("install"));
  it("none otherwise", () => expect(nudgeKind(base)).toBe("none"));
});
