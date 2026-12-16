import { useEffect, useState } from "react";

export type Route =
  | { name: "home" }
  | { name: "map"; id: string }
  | { name: "settings" }
  | { name: "today" };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "map" && parts[1]) return { name: "map", id: decodeURIComponent(parts[1]) };
  if (parts[0] === "settings") return { name: "settings" };
  if (parts[0] === "today") return { name: "today" };
  return { name: "home" };
}

export const routeHref = {
  home: "#/",
  settings: "#/settings",
  today: "#/today",
  map: (id: string) => `#/map/${encodeURIComponent(id)}`,
};

/** Hash routing: navigation pushes history entries, so browser back works. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function navigate(href: string) {
  window.location.hash = href;
}
