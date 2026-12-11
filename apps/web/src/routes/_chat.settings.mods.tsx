import { createFileRoute } from "@tanstack/react-router";

import { ModsSettingsPage } from "../dynamic/ux/ModsSettingsPage";

export const Route = createFileRoute("/_chat/settings/mods")({ component: ModsSettingsPage });
