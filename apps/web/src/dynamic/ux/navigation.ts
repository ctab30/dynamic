import { useRouter } from "@tanstack/react-router";

/*
 * WP-D owns the route files for these pages (ENGINE_SPEC §14), so links go through the history by
 * path and the mod detail reads its id from the raw search string. Nothing here depends on how a
 * route declares its search schema.
 */

export const DYNAMIC_VIEWS_PATH = "/views";
export const DYNAMIC_MODS_SETTINGS_PATH = "/settings/mods";
export const APPEARANCE_SETTINGS_PATH = "/settings/appearance";

export type ModDetailSection = "code" | "history" | "errors";

const MOD_SEARCH_KEY = "mod";

/** The section is a hash, so the settings page scrolls to and focuses it like a search result. */
export function modDetailHref(modId: string, section?: ModDetailSection): string {
  const search = new URLSearchParams({ [MOD_SEARCH_KEY]: modId });
  return `${DYNAMIC_MODS_SETTINGS_PATH}?${search.toString()}${section ? `#${section}` : ""}`;
}

export function readSelectedModId(searchStr: string): string | null {
  const search = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
  // TanStack serializes search values as JSON, so a string can arrive quoted.
  const modId = search.get(MOD_SEARCH_KEY)?.replace(/^"(.*)"$/, "$1") ?? null;
  return modId === null || modId.length === 0 ? null : modId;
}

export function useDynamicNavigate() {
  const router = useRouter();
  return (href: string) => router.history.push(href);
}
