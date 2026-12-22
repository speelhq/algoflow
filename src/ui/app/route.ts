// The four pages and their hash routes; a hash that names nothing or a problem id with no
// challenge shows the Problems page, and a Playground id whose key storage doesn't hold shows the
// Playground page. A window whose open program another window deletes takes the Playground page
// and its address. A route that names a program opens it before React draws its page, so no page
// ever draws with the program of the page before, and a route that names none saves the edit of
// the program it leaves.
import { useSyncExternalStore } from "react";
import { findChallenge } from "@/challenges";
import { openProgram } from "@/store/open";
import { flushSave, isPlaygroundProgram, subscribePlayground } from "@/store/program";

export type Route =
  | { page: "problems" }
  | { page: "problem"; id: string }
  | { page: "playground" }
  | { page: "program"; id: string };

const PROBLEMS: Route = { page: "problems" };
const PLAYGROUND: Route = { page: "playground" };

function decode(segment: string): string | undefined {
  try {
    const text = decodeURIComponent(segment);
    return text === "" ? undefined : text;
  } catch {
    return undefined;
  }
}

/** The route a hash names by its shape alone; anything else is the Problems page. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "");
  const [first, second, ...rest] = path.split("/").slice(1);
  if (rest.length > 0) return PROBLEMS;
  const param = second === undefined ? undefined : decode(second);
  if (first === "play") {
    if (second === undefined) return PLAYGROUND;
    return param === undefined ? PROBLEMS : { page: "program", id: param };
  }
  if (first === "p" && param !== undefined) return { page: "problem", id: param };
  return PROBLEMS;
}

/** As `parseRoute`, with a problem id that names no challenge sent to Problems, and a Playground id whose key storage doesn't hold to the Playground. */
export function resolveRoute(hash: string): Route {
  const route = parseRoute(hash);
  if (route.page === "problem" && !findChallenge(route.id)) return PROBLEMS;
  if (route.page === "program" && !isPlaygroundProgram(route.id)) return PLAYGROUND;
  return route;
}

export function routeHash(route: Route): string {
  switch (route.page) {
    case "problems":
      return "#/";
    case "problem":
      return `#/p/${encodeURIComponent(route.id)}`;
    case "playground":
      return "#/play";
    case "program":
      return `#/play/${encodeURIComponent(route.id)}`;
  }
}

let current: Route = PROBLEMS;
const listeners = new Set<() => void>();

/** Takes the route the hash names: its program opened, or the edit waiting saved, then the pages told. */
function follow(): void {
  current = resolveRoute(window.location.hash);
  if (current.page === "problem" || current.page === "program") openProgram(current.id);
  else flushSave();
  for (const listener of listeners) listener();
}

/** Follows the hash from now on, and leaves a program that another window deletes for the page and the address that the hash then resolves to; called once, before the first render. */
export function startRouting(): void {
  follow();
  window.addEventListener("hashchange", follow);
  subscribePlayground(() => {
    const route = resolveRoute(window.location.hash);
    if (route.page === current.page) return;
    history.replaceState(null, "", routeHash(route));
    follow();
  });
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => current);
}

export function navigate(route: Route): void {
  window.location.hash = routeHash(route);
}
