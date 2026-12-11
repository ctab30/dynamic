import {
  isDefaultSidebarRowLayout as isDefaultLayoutFor,
  resolveSidebarRowLayout as resolveLayoutWith,
  storedSidebarRowLayout as storedLayoutFor,
  type SidebarRowLayout,
  type SidebarRowToken,
  type StoredSidebarRowLayout,
} from "@t3tools/client-runtime/thread-row-layout";

export * from "@t3tools/client-runtime/thread-row-layout";

/**
 * The desktop sidebar's default row (Native design): the title and its age on the first line,
 * after the leading status slot; the project and the thread's live traits quietly under it.
 * Environment shows only for another machine's threads, so it costs nothing on this one. Every
 * item can still be placed in Appearance; a stored layout keeps the lines it names.
 */
export const WEB_DEFAULT_STORED_LAYOUT = {
  top: ["title", "time"],
  middle: [],
  bottom: [
    "projectName",
    "spacer",
    "environment:wide",
    "terminals",
    "subagents",
    "pullRequest",
    "issues",
  ],
  hidden: ["projectIcon", "branch:wide", "agents"],
} as const satisfies Parameters<typeof resolveLayoutWith>[1];

export function resolveSidebarRowLayout(stored: StoredSidebarRowLayout): SidebarRowLayout {
  return resolveLayoutWith(stored, WEB_DEFAULT_STORED_LAYOUT);
}

export function isDefaultSidebarRowLayout(layout: SidebarRowLayout): boolean {
  return isDefaultLayoutFor(layout, WEB_DEFAULT_STORED_LAYOUT);
}

export function storedSidebarRowLayout(layout: SidebarRowLayout): StoredSidebarRowLayout {
  return storedLayoutFor(layout, WEB_DEFAULT_STORED_LAYOUT);
}

export const DEFAULT_SIDEBAR_ROW_LAYOUT = resolveSidebarRowLayout({});

const SHARED_TEXT_CLASS_NAME = "min-w-0 max-w-max basis-0 grow-[100]";

/**
 * Text items split a crowded line evenly and give back what they don't need, so a short branch
 * keeps its full width beside a long project name. Spacers get only what the text leaves over.
 */
export function sidebarRowItemFlexClassName(token: SidebarRowToken, titleStretches: boolean) {
  switch (token.id) {
    case "spacer":
      return "min-w-0 flex-1";
    case "title":
      // A crowded line still leaves the title a few characters.
      return titleStretches
        ? "min-w-12 basis-0 grow-[100]"
        : "min-w-12 max-w-max basis-0 grow-[100]";
    case "projectName":
      return SHARED_TEXT_CLASS_NAME;
    case "branch":
    case "environment":
      return token.form === "compact" ? "shrink-0" : SHARED_TEXT_CLASS_NAME;
    default:
      return "shrink-0";
  }
}
