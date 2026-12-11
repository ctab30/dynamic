import { createFileRoute } from "@tanstack/react-router";

import { ViewsPage } from "../dynamic/ux/ViewsPage";

export const Route = createFileRoute("/_chat/views")({
  component: ViewsPage,
});
