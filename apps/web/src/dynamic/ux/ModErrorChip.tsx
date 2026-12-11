import type { DynamicRuntimeError, ThreadId } from "@t3tools/contracts";
import { T, useGT, Var } from "gt-react";
import { CircleXIcon } from "lucide-react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { buildFixPrompt, useAskAgent } from "./askAgent";
import { useDynamicActions } from "./useDynamicActions";

const PHASE_FAILURES = {
  load: "load",
  link: "load",
  setup: "start",
  render: "render",
  event: "run",
  async: "run",
  css: "style",
} as const satisfies Record<DynamicRuntimeError["phase"], string>;

function errorLocation(error: DynamicRuntimeError): string | null {
  if (!error.file) return null;
  return error.line ? `${error.file}:${error.line}` : error.file;
}

/**
 * Where a mod's item failed: what failed, where in its source, and the three ways out. Shown in
 * place of the item; overrides fall back to the stock component instead.
 */
export function ModErrorChip({
  modId,
  modName,
  revision,
  error,
  recentErrors,
  originThreadId,
  onRetry,
  className,
}: {
  readonly modId: string;
  readonly modName: string;
  readonly revision: number;
  readonly error: DynamicRuntimeError;
  readonly recentErrors?: ReadonlyArray<DynamicRuntimeError>;
  readonly originThreadId?: ThreadId;
  readonly onRetry: () => void;
  readonly className?: string;
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const askAgent = useAskAgent();
  const location = errorLocation(error);
  const phase = PHASE_FAILURES[error.phase];
  const title =
    phase === "load"
      ? gt`${{ name: modName }} failed to load`
      : phase === "start"
        ? gt`${{ name: modName }} failed to start`
        : phase === "style"
          ? gt`${{ name: modName }} has a style error`
          : phase === "render"
            ? gt`${{ name: modName }} failed to render`
            : gt`${{ name: modName }} hit an error`;
  return (
    <div
      role="alert"
      data-dynamic-error-chip={modId}
      className={cn(
        "surface-glass flex min-w-0 flex-col gap-1.5 rounded-lg px-3 py-2 text-sm shadow-sm",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <CircleXIcon aria-hidden className="size-4 shrink-0 text-destructive" />
        <span className="min-w-0 truncate font-medium">{title}</span>
      </div>
      <p className="line-clamp-2 min-w-0 text-xs text-muted-foreground">
        {location === null ? (
          error.message
        ) : (
          <T>
            <Var>{error.message}</Var> at{" "}
            <code className="font-mono">
              <Var>{location}</Var>
            </code>
          </T>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <Button size="xs" variant="outline" onClick={onRetry}>
          <T>Retry</T>
        </Button>
        <Button
          size="xs"
          variant="ghost"
          disabled={!actions.canWrite}
          onClick={() => void actions.remove({ id: modId, name: modName })}
        >
          <T>Remove</T>
        </Button>
        <Button
          size="xs"
          variant="ghost"
          onClick={() =>
            void askAgent({
              ...(originThreadId === undefined ? {} : { threadId: originThreadId }),
              prompt: buildFixPrompt({
                modId,
                modName,
                revision,
                errors: recentErrors && recentErrors.length > 0 ? recentErrors : [error],
              }),
            })
          }
        >
          <T>Ask Agent to Fix</T>
        </Button>
      </div>
    </div>
  );
}
