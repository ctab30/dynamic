import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { useAtomValue } from "@effect/atom-react";
import type { DynamicModPackage } from "@t3tools/contracts";
import {
  WALKTHROUGH_TODO_MOD_ID,
  walkthroughTodoSeedItems,
} from "@t3tools/shared/dynamic/walkthroughTodo";
import { useGT } from "gt-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { dynamicUiEnvironment } from "../commands";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { liveIndexAtom } from "../store";
import { summarizeDraft } from "../ux/logic";
import { useDynamicActions } from "../ux/useDynamicActions";
import {
  advanceWalkthrough,
  closeWalkthrough,
  closedWalkthrough,
  openWalkthrough,
  readWalkthroughSeen,
  requestDynamicWalkthrough,
  retreatWalkthrough,
  shouldShowWalkthroughPrompt,
  WALKTHROUGH_OPEN_EVENT,
  WALKTHROUGH_STEPS,
  walkthroughStepNumber,
  writeWalkthroughSeen,
  type WalkthroughSeen,
  type WalkthroughState,
  type WalkthroughStepId,
} from "./logic";
import { walkthroughTodoPackage } from "./package";

const STEP_SELECTORS: Record<WalkthroughStepId, readonly string[]> = {
  intro: ['[data-sidebar="sidebar"]'],
  todo: [`[data-dynamic-mod="${WALKTHROUGH_TODO_MOD_ID}"]`, '[data-dynamic-slot="sidebar.footer"]'],
  keep: ['[data-slot="dynamic-pending-bar"]', '[data-dynamic-control="keep"]'],
  history: ["[data-dynamic-views-nav]", "[data-dynamic-undo]"],
  finish: [],
};

type InstallState = "idle" | "ready" | "failed";

let installInflight: Promise<boolean> | null = null;

/** Replaces whatever the list stored with the same three sample tasks. */
async function seedWalkthroughTodoStorage(): Promise<void> {
  const environmentId = appAtomRegistry.get(localEnvironmentIdAtom);
  if (!environmentId) return;
  const settled = await runAtomCommand(appAtomRegistry, dynamicUiEnvironment.storageSet, {
    environmentId,
    input: { modId: WALKTHROUGH_TODO_MOD_ID, key: "items", value: walkthroughTodoSeedItems() },
  });
  if (settled._tag !== "Success") {
    console.error("[dynamic] could not seed the walkthrough to-do list");
  }
}

function installWalkthroughTodo(
  importPackage: (pkg: DynamicModPackage) => Promise<unknown>,
): Promise<boolean> {
  installInflight ??= walkthroughTodoPackage()
    .then((pkg) => importPackage(pkg))
    .then((result) => {
      if (result === null) {
        installInflight = null;
        return false;
      }
      return true;
    })
    .catch(() => {
      installInflight = null;
      return false;
    });
  return installInflight;
}

function findTarget(selectors: readonly string[]): DOMRect | null {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (element === null) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) return rect;
  }
  return null;
}

function intersects(
  card: { top: number; left: number; width: number; height: number },
  rect: DOMRect,
): boolean {
  return (
    card.left < rect.right &&
    card.left + card.width > rect.left &&
    card.top < rect.bottom &&
    card.top + card.height > rect.top
  );
}

function placeCard(rect: DOMRect | null, card: DOMRect): { top: number; left: number } {
  const margin = 12;
  const width = card.width || 320;
  const height = card.height || 180;
  const viewWidth = window.innerWidth;
  const viewHeight = window.innerHeight;
  const clamp = (left: number, top: number) => ({
    left: Math.max(margin, Math.min(left, viewWidth - width - margin)),
    top: Math.max(margin, Math.min(top, viewHeight - height - margin)),
  });
  if (rect === null) return clamp((viewWidth - width) / 2, 96);
  const sidebar = document.querySelector("[data-sidebar='sidebar']")?.getBoundingClientRect();
  const inSidebar =
    sidebar !== undefined &&
    rect.left >= sidebar.left - 1 &&
    rect.right <= sidebar.right + 8 &&
    rect.top >= sidebar.top - 1 &&
    rect.bottom <= sidebar.bottom + 8;
  const anchorRight = inSidebar && sidebar !== undefined ? sidebar.right : rect.right;
  const beside =
    rect.height > viewHeight * 0.55 ? 80 : rect.top + Math.max(0, (rect.height - height) / 2);
  const candidates = [
    { left: anchorRight + margin, top: beside },
    { left: rect.left - width - margin, top: beside },
    { left: rect.left, top: rect.bottom + margin },
    { left: rect.left, top: rect.top - height - margin },
  ];
  for (const candidate of candidates) {
    const placed = clamp(candidate.left, candidate.top);
    if (!intersects({ ...placed, width, height }, rect)) return placed;
  }
  return clamp(viewWidth - width - margin, 96);
}

function Spotlight({
  state,
  onChange,
}: {
  readonly state: WalkthroughState;
  readonly onChange: (state: WalkthroughState) => void;
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const index = useAtomValue(liveIndexAtom);
  const importPackage = actions.importPackage;
  const cardRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<DOMRect | null>(null);
  const [cardBox, setCardBox] = useState({ top: 24, left: 24 });
  const [install, setInstall] = useState<InstallState>("idle");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- installs the to-do mod through the live engine when the tour reaches that step
  useEffect(() => {
    if (!state.open || state.step !== "todo") return;
    let cancelled = false;
    void installWalkthroughTodo(importPackage)
      .then((ok) => (ok ? seedWalkthroughTodoStorage().then(() => true) : false))
      .then((ok) => {
        if (!cancelled) setInstall(ok ? "ready" : "failed");
      });
    return () => {
      cancelled = true;
    };
  }, [importPackage, state.open, state.step]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the spotlight cutout aligned with the highlighted element
  useLayoutEffect(() => {
    if (!state.open) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = findTarget(STEP_SELECTORS[state.step]);
      setTarget(rect);
      const card = cardRef.current?.getBoundingClientRect();
      if (card) setCardBox(placeCard(rect, card));
    };
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(measure);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [state.open, state.step]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Escape closes the tour from anywhere in the window
  useEffect(() => {
    if (!state.open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onChange(closeWalkthrough(state));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onChange, state]);

  if (!state.open) return null;

  const copy = stepCopy(state.step, gt);
  const step = walkthroughStepNumber(state.step);
  const hole =
    target === null
      ? null
      : {
          top: Math.max(0, target.top - 6),
          left: Math.max(0, target.left - 6),
          width: Math.max(0, target.width + 12),
          height: Math.max(0, target.height + 12),
        };
  const summary = summarizeDraft(index);
  const kept =
    index?.live.some((mod) => mod.id === WALKTHROUGH_TODO_MOD_ID && mod.state === "kept") ?? false;

  const finish = (seen: WalkthroughSeen) => {
    writeWalkthroughSeen(window.localStorage, seen);
    onChange(closeWalkthrough(state));
  };

  const keepList = () => {
    if (kept) {
      finish("completed");
      return;
    }
    void actions
      .keep({ id: WALKTHROUGH_TODO_MOD_ID, name: gt`To-Do List` }, summary.activeIsOriginal)
      .then(() => finish("completed"));
  };

  const reset = () => {
    const switching = !summary.activeIsOriginal && summary.activeView !== null;
    const pending = summary.count > 0;
    const done = () => finish("completed");
    if (switching) {
      void actions.switchView("original", pending ? "discard" : undefined).then(done);
      return;
    }
    if (pending) {
      void actions.discard(summary.count).then(done);
      return;
    }
    done();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40" data-dynamic-walkthrough="">
      {hole === null ? (
        <div className="absolute inset-0 z-0 bg-black/40" />
      ) : (
        <div
          className="absolute z-0 rounded-lg ring-2 ring-label-1/80"
          style={{
            top: hole.top,
            left: hole.left,
            width: hole.width,
            height: hole.height,
            boxShadow: "0 0 0 9999px color-mix(in srgb, black 45%, transparent)",
          }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={gt`Dynamic walkthrough`}
        className="pointer-events-auto absolute z-10 flex w-80 max-w-[calc(100vw-24px)] flex-col gap-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg"
        style={{ top: cardBox.top, left: cardBox.left }}
      >
        <p className="text-xs text-label-2 tabular-nums">
          {gt`Step ${{ step }} of ${{ total: WALKTHROUGH_STEPS.length }}`}
        </p>
        <h2 className="text-sm font-semibold">{copy.title}</h2>
        <p className="text-sm text-label-2">{copy.body}</p>
        {state.step === "todo" && install !== "ready" && install !== "failed" ? (
          <p className="text-sm text-label-2">{gt`Adding the to-do list.`}</p>
        ) : null}
        {state.step === "todo" && install === "failed" ? (
          <p className="text-sm text-label-2">
            {gt`The to-do list did not install. You can skip this step.`}
          </p>
        ) : null}
        <div className="flex items-center gap-2">
          {state.step === "finish" ? (
            <>
              <Button size="xs" onClick={keepList}>
                {gt`Keep the To-Do List`}
              </Button>
              <Button size="xs" variant="ghost" onClick={reset}>
                {gt`Reset to Original`}
              </Button>
            </>
          ) : (
            <>
              {state.step !== "intro" ? (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onChange(retreatWalkthrough(state))}
                >
                  {gt`Back`}
                </Button>
              ) : null}
              <Button size="xs" onClick={() => onChange(advanceWalkthrough(state))}>
                {gt`Next`}
              </Button>
            </>
          )}
          <Button
            size="xs"
            variant="ghost"
            className="ms-auto"
            onClick={() => finish(state.step === "finish" ? "completed" : "dismissed")}
          >
            {gt`Skip`}
          </Button>
        </div>
      </div>
    </div>
  );
}

function stepCopy(step: WalkthroughStepId, gt: ReturnType<typeof useGT>) {
  switch (step) {
    case "intro":
      return {
        title: gt`Dynamic`,
        body: gt`Agents can reshape this app while you watch. Every change can be undone.`,
      };
    case "todo":
      return {
        title: gt`Add a To-Do List`,
        body: gt`This list is a real mod in the sidebar. Add a task and check it off.`,
      };
    case "keep":
      return {
        title: gt`Keep or Save a View`,
        body: gt`A new mod starts as an unsaved change. Keep saves it into a view. Save as View gives that view a name.`,
      };
    case "history":
      return {
        title: gt`Original and Undo`,
        body: gt`The Views item in the sidebar switches back to Original. Undo in the review list reverses a change.`,
      };
    case "finish":
      return {
        title: gt`Keep the List`,
        body: gt`Keep the to-do list in a view, or reset this window to Original.`,
      };
  }
}

/** One-time sidebar chip. Dismiss and starting the tour both hide it for good. */
export function DynamicWalkthroughPrompt() {
  const gt = useGT();
  const [seen, setSeen] = useState<WalkthroughSeen | null>(() =>
    typeof window === "undefined" ? "dismissed" : readWalkthroughSeen(window.localStorage),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hides the chip when the palette, Views, or Settings starts the tour
  useEffect(() => {
    const hide = () => setSeen("dismissed");
    window.addEventListener(WALKTHROUGH_OPEN_EVENT, hide);
    return () => window.removeEventListener(WALKTHROUGH_OPEN_EVENT, hide);
  }, []);

  if (!shouldShowWalkthroughPrompt(seen)) return null;

  const dismiss = () => {
    writeWalkthroughSeen(window.localStorage, "dismissed");
    setSeen("dismissed");
  };

  return (
    <div
      className="flex min-w-0 flex-col gap-2 rounded-lg bg-fill-3 p-2.5 text-label-1"
      data-dynamic-walkthrough-prompt=""
    >
      <p className="text-sm font-medium">{gt`See Dynamic`}</p>
      <p className="text-xs text-label-2">{gt`A short walkthrough adds a to-do list you can use.`}</p>
      <div className="flex gap-2">
        <Button size="xs" onClick={() => requestDynamicWalkthrough()}>
          {gt`Start Walkthrough`}
        </Button>
        <Button size="xs" variant="ghost" onClick={dismiss}>
          {gt`Not Now`}
        </Button>
      </div>
    </div>
  );
}

/** Spotlight tour. Palette, Views, Settings, and the sidebar chip open it. */
export function DynamicWalkthrough() {
  const [state, setState] = useState<WalkthroughState>(closedWalkthrough);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the command palette, Views, and Settings open this tour
  useEffect(() => {
    const open = () => {
      writeWalkthroughSeen(window.localStorage, "dismissed");
      setState(openWalkthrough());
    };
    window.addEventListener(WALKTHROUGH_OPEN_EVENT, open);
    return () => window.removeEventListener(WALKTHROUGH_OPEN_EVENT, open);
  }, []);

  return <Spotlight state={state} onChange={setState} />;
}
