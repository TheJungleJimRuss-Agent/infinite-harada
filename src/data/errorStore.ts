import { useSyncExternalStore } from "react";

/** Tiny shared store for failed writes. The data layer reports; the banner shows. */
let message: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function describeError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  const msg = (e as { message?: string })?.message ?? String(e);
  if (name === "QuotaExceededError" || /quota/i.test(msg)) return "Storage is full. Your latest change was not saved.";
  return `Your latest change was not saved: ${msg}`;
}

export function reportError(e: unknown) {
  message = describeError(e);
  emit();
}
export function clearError() {
  if (message === null) return;
  message = null;
  emit();
}
export function getError() { return message; }

export function useReportedError(): string | null {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    getError,
    getError,
  );
}
