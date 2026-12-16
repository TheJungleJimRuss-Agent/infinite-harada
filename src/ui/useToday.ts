import { useEffect, useState } from "react";
import { todayLocal } from "../domain/due";
import { msUntilNextMidnight } from "../domain/routines";

/** Today's local date key; updates at local midnight and when the tab becomes visible again. */
export function useToday(now: () => Date = () => new Date()): string {
  const [today, setToday] = useState(() => todayLocal(now()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      setToday(todayLocal(now()));
      clearTimeout(timer);
      // +50ms so the timer never fires just before the boundary.
      timer = setTimeout(sync, msUntilNextMidnight(now()) + 50);
    };
    sync();
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", sync);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return today;
}
