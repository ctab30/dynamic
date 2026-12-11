import { useAtomValue } from "@effect/atom-react";
import { createPortal } from "react-dom";

import { ModBoundary } from "../runtime/ModBoundary";
import { ModItem } from "../runtime/ModItem";
import { surfacesAtom, useDynamicHostLayers } from "../store";

const NO_PROPS: Record<string, unknown> = Object.freeze({});

const reportHostError = (error: unknown) => {
  console.error("[dynamic] host layer failed", error);
};

function DynamicHostLayers() {
  const { anchors } = useAtomValue(surfacesAtom);
  const layers = useDynamicHostLayers();
  return (
    <>
      {anchors.map((mount) =>
        createPortal(<ModItem entry={mount.entry} props={NO_PROPS} />, mount.node, mount.id),
      )}
      {layers.map((Layer, index) => (
        // Layers register once at startup and are never reordered.
        // oxlint-disable-next-line react/no-array-index-key -- append-only list of distinct components
        <Layer key={index} />
      ))}
    </>
  );
}

/**
 * Mounted once beside `<ThreadPopoutHost/>` (docs/dynamic/ENGINE_SPEC.md §6.1, §6.3): portals
 * anchor contributions into their mount nodes and renders the registered host layers (chrome,
 * pending bar, safe-mode banner). Its own boundary keeps an engine error out of the app.
 */
export function DynamicHost() {
  return (
    <ModBoundary onError={reportHostError} fallback={null}>
      <DynamicHostLayers />
    </ModBoundary>
  );
}
