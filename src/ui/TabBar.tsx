import type { ReactNode } from "react";
import { routeHref, type Route } from "./useRoute";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const TABS: { label: string; href: string; routes: string[]; icon: ReactNode }[] = [
  { label: "Maps", href: routeHref.home, routes: ["home"], icon: svg(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>) },
  { label: "Today", href: routeHref.today, routes: ["today"], icon: svg(<><circle cx="12" cy="12" r="9" /><path d="m8 12.5 3 3 5-6" /></>) },
  { label: "Calendar", href: routeHref.calendar, routes: ["calendar"], icon: svg(<><rect x="3" y="4.5" width="18" height="16" rx="2" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></>) },
  { label: "Statistics", href: routeHref.stats, routes: ["stats", "statsGoal"], icon: svg(<path d="M5 20V11M12 20V4M19 20v-6" />) },
  { label: "Settings", href: routeHref.settings, routes: ["settings"], icon: svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></>) },
];

/** Bottom navigation for the top-level pages: icons only, names for screen readers. */
export function TabBar({ route }: { route: Route }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => {
        const current = t.routes.includes(route.name);
        return (
          <a key={t.label} className={`tab${current ? " current" : ""}`} href={t.href} aria-label={t.label} aria-current={current ? "page" : undefined}>
            {t.icon}
          </a>
        );
      })}
    </nav>
  );
}
