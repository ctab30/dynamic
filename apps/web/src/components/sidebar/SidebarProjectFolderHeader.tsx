import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ContextMenuSource } from "@t3tools/contracts";
import { ChevronDownIcon, PlusIcon } from "lucide-react";
import { T, useGT, useMessages, Var } from "gt-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { contextMenuSourceOf } from "../../contextMenuSource";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { resolveThreadStatusOf, strongestThreadStatus } from "../thread-status/resolveThreadStatus";
import { ThreadStatusGlyph } from "../thread-status/ThreadStatusGlyph";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** The folder's sidebar tree row; its thread rows name it as their parent. */
export function sidebarFolderRowId(projectKey: string) {
  return `folder:${projectKey}`;
}

/**
 * A project folder in the boring sidebar. It reads as a source-list section header (doctrine §9):
 * the project's name in caption 600, with the strongest status of its hidden threads. The chevron
 * and the new-thread button appear on hover or focus; the context menu holds the rest.
 */
export const SidebarProjectFolderHeader = memo(function SidebarProjectFolderHeader(props: {
  group: SidebarProjectSnapshot;
  collapsed: boolean;
  hiddenThreads: readonly EnvironmentThreadShell[];
  onToggle: (group: SidebarProjectSnapshot) => void;
  onNewThread: (group: SidebarProjectSnapshot) => void;
  onContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { group, collapsed, hiddenThreads } = props;
  const rowId = sidebarFolderRowId(group.projectKey);
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const hasHiddenThreads = hiddenThreads.length > 0;
  const hiddenStatus = hasHiddenThreads
    ? strongestThreadStatus(
        hiddenThreads.map((thread) =>
          resolveThreadStatusOf({
            ...thread,
            lastVisitedAt: resolveThreadLastVisitedAt(
              thread.lastVisitedAt,
              localLastVisitedAtById[
                scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))
              ],
            ),
          }),
        ),
      )
    : null;
  const hiddenStatusWords = hiddenStatus === null ? null : m(hiddenStatus.words);
  const hiddenCount = collapsed ? hiddenThreads.length : 0;
  return (
    <li
      data-testid="sidebar-project-folder"
      className="group/project-folder relative mt-4 list-none first:mt-0"
    >
      <button
        type="button"
        data-sidebar-row={rowId}
        aria-expanded={!collapsed}
        onClick={() => props.onToggle(group)}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            group,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
        className="flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-caption font-semibold text-sidebar-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1 truncate" dir={textDirection(group.displayName)}>
          {group.displayName}
        </span>
        {hiddenStatus !== null && hiddenStatusWords !== null ? (
          <ThreadStatusGlyph
            kind={hiddenStatus.kind}
            label={gt`Hidden threads: ${{ status: hiddenStatusWords }}`}
          />
        ) : null}
        {hiddenCount > 0 ? (
          <span className="sr-only">
            <T>
              <Var>{hiddenCount}</Var> hidden
            </T>
          </span>
        ) : null}
        {/* Room for the new-thread button, which shows over it on hover or focus. */}
        <span
          aria-hidden
          className="hidden w-6 shrink-0 group-hover/project-folder:block group-has-[[data-sidebar-action-for]:focus]/project-folder:block pointer-coarse:block"
        />
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 opacity-0 transition-opacity group-hover/project-folder:opacity-100 group-focus-within/project-folder:opacity-100 pointer-coarse:opacity-100",
            collapsed && "-rotate-90",
          )}
        />
      </button>
      {/* Sits in the room the header leaves for it, left of the chevron. */}
      <span className="absolute inset-y-0 right-5 flex items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/project-folder:opacity-100 pointer-coarse:opacity-100">
        <SharedTooltipTrigger
          render={
            <Button
              data-sidebar-action-for={rowId}
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`New thread in ${{ project: group.displayName }}`}
              onClick={() => props.onNewThread(group)}
            />
          }
          label={
            <>
              <T>
                New thread in <Var>{group.displayName}</Var>
              </T>
            </>
          }
        >
          <PlusIcon aria-hidden />
        </SharedTooltipTrigger>
      </span>
    </li>
  );
});
