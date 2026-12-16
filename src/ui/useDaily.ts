import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Repository } from "../data/repository";
import type { DailySnapshot } from "../domain/daily";
import type { DailyCheck, Goal, RemovedItem, ScheduleChange } from "../domain/types";

interface Data { schedule: ScheduleChange[]; checks: DailyCheck[]; removed: RemovedItem[] }

const same = (c: DailyCheck, goalId: string, date: string) => c.goalId === goalId && c.date === date;

/** Daily goal data (Schedule log, Checks, removed items) shared by Today and both canvases.
 * `snapshot` is null until loaded. Checks update optimistically and roll back if the write fails. */
export function useDaily(repo: Repository, goals: readonly Goal[], onError: (e: unknown) => void) {
  const [data, setData] = useState<Data | null>(null);
  const ref = useRef<Data | null>(null);
  ref.current = data;
  const errRef = useRef(onError);
  errRef.current = onError;

  useEffect(() => {
    let live = true;
    Promise.all([repo.listSchedule(), repo.listDailyChecks(), repo.listRemovedItems()])
      .then(([schedule, checks, removed]) => { if (live) setData({ schedule, checks, removed }); })
      .catch((e) => { if (live) errRef.current(e); });
    return () => { live = false; };
  }, [repo]);

  const snapshot = useMemo<DailySnapshot | null>(() => (data ? { goals, ...data } : null), [goals, data]);

  const toggleCheck = useCallback((goalId: string, date: string) => {
    const cur = ref.current;
    if (!cur) return;
    const has = cur.checks.some((c) => same(c, goalId, date));
    const apply = (on: boolean) => setData((d) => d && {
      ...d, checks: on ? [...d.checks.filter((c) => !same(c, goalId, date)), { goalId, date }] : d.checks.filter((c) => !same(c, goalId, date)),
    });
    apply(!has);
    (has ? repo.removeDailyCheck(goalId, date) : repo.addDailyCheck({ goalId, date })).catch((e) => { apply(has); errRef.current(e); });
  }, [repo]);

  const saveSchedule = useCallback((change: ScheduleChange): Promise<void> => {
    setData((d) => d && { ...d, schedule: [...d.schedule.filter((c) => !(c.goalId === change.goalId && c.from === change.from)), change] });
    return repo.saveScheduleChange(change).catch((e) => { errRef.current(e); throw e; });
  }, [repo]);

  return { snapshot, schedule: data?.schedule, toggleCheck, saveSchedule };
}
