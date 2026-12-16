import { reportError } from "./errorStore";
import { requestPersistOnce } from "./persist";
import type { Repository } from "./repository";

const WRITES = new Set<string>([
  "saveMap", "saveMapWithGoals", "deleteMap", "saveGoal", "saveGoals", "deleteGoals",
  "saveScheduleChange", "addDailyCheck", "removeDailyCheck", "replaceAll",
]);

/**
 * Wraps a Repository: any failed write is reported to the error store (and still
 * rethrown), and the first successful write asks the browser for persistent storage.
 */
export function withWriteReporting(inner: Repository): Repository {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop !== "string" || !WRITES.has(prop) || typeof value !== "function") return value;
      return async (...args: unknown[]) => {
        try {
          const result = await value.apply(target, args);
          requestPersistOnce();
          return result;
        } catch (e) {
          reportError(e);
          throw e;
        }
      };
    },
  });
}
