export const DISMISS_KEY = "ih.installNudge.dismissedAt";
export const DISMISS_DAYS = 30;
const DAY = 86_400_000;

type Store = Pick<Storage, "getItem" | "setItem">;

export function isIosSafari(userAgent: string, maxTouchPoints: number): boolean {
  const iosDevice = /iPhone|iPad|iPod/.test(userAgent);
  // iPadOS 13+ Safari reports a Mac user agent; touch points tell them apart.
  const ipadAsMac = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  if (!iosDevice && !ipadAsMac) return false;
  // Other iOS browsers (Chrome, Firefox, Edge) carry their own tokens.
  return !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent);
}

export function isStandalone(displayModeStandalone: boolean, navigatorStandalone: boolean | undefined): boolean {
  return displayModeStandalone || navigatorStandalone === true;
}

export function isDismissed(store: Store, now: number): boolean {
  try {
    const at = Number(store.getItem(DISMISS_KEY));
    return Number.isFinite(at) && at > 0 && now - at <= DISMISS_DAYS * DAY;
  } catch {
    return false;
  }
}

export function dismiss(store: Store, now: number): void {
  try {
    store.setItem(DISMISS_KEY, String(now));
  } catch {
    /* storage unavailable: the nudge just returns next visit */
  }
}

export type NudgeKind = "none" | "ios" | "install";

export function nudgeKind(s: { standalone: boolean; dismissed: boolean; iosSafari: boolean; hasPrompt: boolean }): NudgeKind {
  if (s.standalone || s.dismissed) return "none";
  if (s.iosSafari) return "ios";
  if (s.hasPrompt) return "install";
  return "none";
}
