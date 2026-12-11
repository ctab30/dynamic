import { useAtomValue } from "@effect/atom-react";
import { T, useGT } from "gt-react";
import { ShieldIcon } from "lucide-react";

import { Button } from "../../components/ui/button";
import { exitDynamicSafeMode } from "../startDynamicUi";
import { liveIndexAtom, safeModeAtom } from "../store";
import { useDynamicActions } from "./useDynamicActions";

/**
 * Safe mode is per session (ENGINE_SPEC §9.5): mods are off in this window only. After a crash
 * loop the banner names the paused mods so one can be removed before turning the rest back on.
 */
export function SafeModeBanner() {
  const gt = useGT();
  const safeMode = useAtomValue(safeModeAtom);
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  if (!safeMode.active) return null;
  const paused = safeMode.pausedModIds.map((modId) => ({
    id: modId,
    name: index?.library.find((mod) => mod.id === modId)?.name ?? modId,
  }));
  const crashed = safeMode.reason === "crash-loop" || safeMode.reason === "unresponsive";
  return (
    <div className="pointer-events-none fixed inset-x-0 top-(--workspace-topbar-height) z-50 flex justify-center px-3 pt-2">
      <div
        role="status"
        aria-label={gt`Mods are off`}
        className="surface-glass pointer-events-auto flex max-w-xl flex-col gap-2 rounded-xl px-4 py-3 text-sm shadow-md"
      >
        <div className="flex items-center gap-3">
          <ShieldIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            {safeMode.reason === "crash-loop" ? (
              <T>Dynamic restarted twice with mods on, so mods are off for this session.</T>
            ) : safeMode.reason === "unresponsive" ? (
              <T>Dynamic stopped responding with mods on, so mods are off for this session.</T>
            ) : (
              <T>Mods are off for this session.</T>
            )}
          </span>
          <Button size="xs" onClick={exitDynamicSafeMode}>
            {crashed && paused.length > 0 ? <T>Retry All</T> : <T>Turn Back On</T>}
          </Button>
        </div>
        {crashed && paused.length > 0 ? (
          <ul className="flex flex-col gap-1 ps-7">
            {paused.map((mod) => (
              <li key={mod.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{mod.name}</span>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={gt`Remove ${{ name: mod.name }}`}
                  disabled={!actions.canWrite}
                  onClick={() => void actions.remove(mod)}
                >
                  <T>Remove</T>
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
