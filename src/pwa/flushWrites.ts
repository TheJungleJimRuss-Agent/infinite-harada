// Seam for "finish pending writes before the service worker swaps the app".
// Dexie writes are awaited by callers, so by default there is nothing to wait for.
// The data layer may adopt registerWriteTracker(promise) for fire-and-forget writes.
const pending = new Set<Promise<unknown>>();

export function registerWriteTracker(write: Promise<unknown>): void {
  const tracked = write.catch(() => undefined).finally(() => pending.delete(tracked));
  pending.add(tracked);
}

export async function flushWrites(): Promise<void> {
  while (pending.size > 0) await Promise.all([...pending]);
}
