import { createFileRoute } from "@tanstack/react-router";

import { ModsSettingsPage } from "../dynamic/ux/ModsSettingsPage";

export const Route = createFileRoute("/_chat/settings/mods")({
  // `?mod=` opens a mod's detail.
  validateSearch: (raw: Record<string, unknown>): { mod?: string } => {
    // TanStack parses search values as JSON, so an all-digit id arrives as a number.
    const mod = typeof raw.mod === "number" ? String(raw.mod) : raw.mod;
    return typeof mod === "string" && mod.length > 0 ? { mod } : {};
  },
  component: ModsSettingsPage,
});
