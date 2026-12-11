import { createFileRoute } from "@tanstack/react-router";

import { DynamicSettingsPage } from "../dynamic/ux/DynamicSettingsPage";

export const Route = createFileRoute("/_chat/settings/dynamic")({ component: DynamicSettingsPage });
