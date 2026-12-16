/** Storage persistence helpers. A denial is a normal outcome, never an error. */
let requested = false;

export function storageSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.storage;
}

/** Asks the browser to persist storage, once per page load. Call after any real save. */
export function requestPersistOnce(): void {
  if (requested || !storageSupported() || typeof navigator.storage.persist !== "function") return;
  requested = true;
  navigator.storage.persist().catch(() => { /* denial or failure: not an error */ });
}

export async function isPersisted(): Promise<boolean | undefined> {
  if (!storageSupported() || typeof navigator.storage.persisted !== "function") return undefined;
  return navigator.storage.persisted();
}

export async function requestPersist(): Promise<boolean | undefined> {
  if (!storageSupported() || typeof navigator.storage.persist !== "function") return undefined;
  requested = true;
  return navigator.storage.persist();
}

export async function storageEstimate(): Promise<{ usage?: number; quota?: number } | undefined> {
  if (!storageSupported() || typeof navigator.storage.estimate !== "function") return undefined;
  return navigator.storage.estimate();
}

/** Test hook. */
export function resetPersistRequest() { requested = false; }
