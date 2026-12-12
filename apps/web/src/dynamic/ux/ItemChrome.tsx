import { useAtomValue } from "@effect/atom-react";
import type { DynamicLiveMod } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { CheckIcon, EllipsisIcon, Undo2Icon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "../../components/ui/button";
import {
  DynamicItemChrome,
  type DynamicItemChromeState,
} from "../../components/ui/dynamic-item-chrome";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../../components/ui/menu";
import { usePortalContainer } from "../../components/ui/portal-container";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { observeResize } from "../../lib/observeResize";
import { emerge, melt } from "../motion/motion";
import { buildChangePrompt, useAskAgent } from "./askAgent";
import {
  type DynamicItem,
  type DynamicItemDecorator,
  liveIndexAtom,
  modStatusAtom,
} from "../store";
import { chromeControls, itemLayout, itemRuntimeError, summarizeDraft } from "./logic";
import { ModErrorChip } from "./ModErrorChip";
import { modDetailHref, useDynamicNavigate } from "./navigation";
import { useDynamicActions } from "./useDynamicActions";

function chromeState(mod: DynamicLiveMod | null, item: DynamicItem): DynamicItemChromeState {
  if (mod !== null && mod.status !== "ok") return "errored";
  return item.state === "kept" ? "kept" : "pending";
}

/** The pill's buttons. Every control is a real button, so the keyboard reaches all of them. */
function ItemChromeControls({
  mod,
  state,
}: {
  readonly mod: Pick<DynamicLiveMod, "id" | "name" | "origin">;
  readonly state: DynamicLiveMod["state"];
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const navigate = useDynamicNavigate();
  const askAgent = useAskAgent();
  const index = useAtomValue(liveIndexAtom);
  const { activeIsOriginal } = summarizeDraft(index);
  const ref = { id: mod.id, name: mod.name };
  const disabled = !actions.canWrite;

  const button = (
    key: string,
    label: string,
    icon: ReactNode,
    onClick: () => void,
    pressed?: boolean,
  ) => (
    <SharedTooltipTrigger
      key={key}
      label={label}
      render={
        <Button
          size="icon-xs-pill"
          variant="ghost-muted"
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          data-dynamic-control={key}
          onClick={onClick}
        >
          {icon}
        </Button>
      }
    />
  );

  return chromeControls(state).map((control) => {
    switch (control) {
      case "keep":
        return button(
          control,
          state === "pending-update" ? gt`Keep Update` : gt`Keep Change`,
          <CheckIcon aria-hidden />,
          () => void actions.keep(ref, activeIsOriginal),
        );
      case "unkeep":
        return button(
          control,
          gt`Unkeep Change`,
          <CheckIcon aria-hidden className="text-primary" />,
          () => void actions.unkeep(ref),
          true,
        );
      case "remove":
        return button(
          control,
          gt`Remove Change`,
          <XIcon aria-hidden />,
          () => void actions.remove(ref),
        );
      case "revert":
        return button(
          control,
          gt`Revert Update`,
          <Undo2Icon aria-hidden />,
          () => void actions.revert(ref),
        );
      case "more":
        return (
          <Menu key={control}>
            <SharedTooltipTrigger
              label={gt`More`}
              render={
                <MenuTrigger
                  render={
                    <Button size="icon-xs-pill" variant="ghost-muted" aria-label={gt`More`} />
                  }
                >
                  <EllipsisIcon aria-hidden />
                </MenuTrigger>
              }
            />
            <MenuPopup align="end">
              <MenuItem onClick={() => navigate(modDetailHref(mod.id, "code"))}>
                <T>View Code</T>
              </MenuItem>
              <MenuItem onClick={() => navigate(modDetailHref(mod.id, "history"))}>
                <T>History</T>
              </MenuItem>
              <MenuItem disabled={disabled} onClick={() => void actions.setDisabled(ref, true)}>
                <T>Turn Off</T>
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                onClick={() =>
                  void askAgent({
                    ...(mod.origin.threadId === undefined ? {} : { threadId: mod.origin.threadId }),
                    prompt: buildChangePrompt({ modId: mod.id, modName: mod.name }),
                  })
                }
              >
                <T>Ask Agent to Change</T>
              </MenuItem>
            </MenuPopup>
          </Menu>
        );
    }
  });
}

/** The pill on an item. Delete or Backspace on its focused controls removes an unsaved change. */
function ItemPill({ mod }: { readonly mod: DynamicLiveMod }) {
  const actions = useDynamicActions();
  return (
    <DynamicItemChrome.Pill
      aria-label={mod.name}
      onKeyDown={(event) => {
        if (mod.state !== "pending-add" || !actions.canWrite) return;
        if (event.key !== "Delete" && event.key !== "Backspace") return;
        event.preventDefault();
        void actions.remove({ id: mod.id, name: mod.name });
      }}
    >
      <ItemChromeControls mod={mod} state={mod.state} />
    </DynamicItemChrome.Pill>
  );
}

function contentsTarget(wrapper: HTMLElement | null): HTMLElement | null {
  const first = wrapper?.firstElementChild;
  return first instanceof HTMLElement ? first : null;
}

/** Emerges an entering item once and melts a leaving one, then tells the registry. */
function useItemMotion(item: DynamicItem, resolveTarget: () => HTMLElement | null) {
  const onPhase = useEffectEvent((phase: DynamicItem["phase"]) => {
    const target = resolveTarget();
    if (phase === "entering") {
      if (!item.animate || target === null) {
        item.onSettled();
        return;
      }
      void emerge(target).then(item.onSettled);
    } else if (phase === "leaving") {
      if (target === null) {
        item.onLeft();
        return;
      }
      void melt(target).then(item.onLeft);
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drives WAAPI animations on the item's DOM node when the registry moves it to a new phase
  useEffect(() => {
    onPhase(item.phase);
  }, [item.phase]);
}

/** What an item that threw shows in its place: the error chip with Retry, Remove and Ask Agent. */
function ItemErrorChip({
  item,
  thrown,
  retry,
}: {
  readonly item: DynamicItem;
  readonly thrown: unknown;
  readonly retry: () => void;
}) {
  const status = useAtomValue(modStatusAtom(item.modId));
  const threadId = status.live?.origin.threadId;
  return (
    <ModErrorChip
      modId={item.modId}
      modName={item.modName}
      revision={item.revision}
      error={itemRuntimeError(thrown, status.errors, item.revision)}
      recentErrors={status.errors}
      {...(threadId === undefined ? {} : { originThreadId: threadId })}
      onRetry={retry}
    />
  );
}

function useLiveMod(modId: string) {
  const index = useAtomValue(liveIndexAtom);
  return index?.live.find((entry) => entry.id === modId) ?? null;
}

/** An item with its own box (a slot or a panel): marks and pill sit in its corners. */
function BoxItemFrame({
  item,
  children,
}: {
  readonly item: DynamicItem;
  readonly children: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const mod = useLiveMod(item.modId);
  const state = chromeState(mod, item);
  useItemMotion(item, () => frameRef.current);
  return (
    <DynamicItemChrome.Root ref={frameRef} state={state} data-dynamic-item-chrome={item.key}>
      {children}
      {state === "pending" ? <DynamicItemChrome.Dot /> : null}
      {mod !== null ? <ItemPill mod={mod} /> : null}
    </DynamicItemChrome.Root>
  );
}

interface OverlayRect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

function sameRect(a: OverlayRect | null, b: OverlayRect) {
  return (
    a !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height
  );
}

/**
 * An item without a box (an override or an anchor mount): the marks live in a fixed layer over
 * the measured content and follow it on resize and scroll.
 */
function ContentsItemFrame({
  item,
  children,
}: {
  readonly item: DynamicItem;
  readonly children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const portalContainer = usePortalContainer();
  const mod = useLiveMod(item.modId);
  const state = chromeState(mod, item);
  const [rect, setRect] = useState<OverlayRect | null>(null);
  const [active, setActive] = useState(false);
  useItemMotion(item, () => contentsTarget(wrapperRef.current));

  const measure = useEffectEvent(() => {
    const target = contentsTarget(wrapperRef.current);
    if (target === null) return;
    const box = target.getBoundingClientRect();
    const next = { top: box.top, left: box.left, width: box.width, height: box.height };
    setRect((previous) => (sameRect(previous, next) ? previous : next));
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the measured content's box (resize, scroll, a swapped first element) so the fixed chrome layer stays over it
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (wrapper === null) return;
    let observed: Element | null = null;
    let stopResize = () => {};
    const bind = () => {
      const target = contentsTarget(wrapper);
      if (target !== observed) {
        stopResize();
        observed = target;
        stopResize = target === null ? () => {} : observeResize(target, () => measure());
      }
      measure();
    };
    bind();
    const children = new MutationObserver(bind);
    children.observe(wrapper, { childList: true });
    const onMove = () => measure();
    window.addEventListener("scroll", onMove, { capture: true, passive: true });
    window.addEventListener("resize", onMove, { passive: true });
    return () => {
      children.disconnect();
      stopResize();
      window.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
    };
  }, []);

  return (
    <>
      <div
        ref={wrapperRef}
        className="contents"
        data-dynamic-item-chrome={item.key}
        onPointerOver={() => setActive(true)}
        onPointerLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setActive(false);
        }}
      >
        {children}
      </div>
      {rect !== null
        ? createPortal(
            <DynamicItemChrome.Overlay
              state={state}
              rect={rect}
              active={active}
              onPointerOver={() => setActive(true)}
              onPointerLeave={() => setActive(false)}
            >
              {state === "pending" ? <DynamicItemChrome.Dot /> : null}
              {mod !== null ? <ItemPill mod={mod} /> : null}
            </DynamicItemChrome.Overlay>,
            portalContainer ?? document.body,
          )
        : null}
    </>
  );
}

export function DynamicItemFrame({
  item,
  children,
}: {
  readonly item: DynamicItem;
  readonly children: ReactNode;
}) {
  return itemLayout(item.contribution) === "box" ? (
    <BoxItemFrame item={item}>{children}</BoxItemFrame>
  ) : (
    <ContentsItemFrame item={item}>{children}</ContentsItemFrame>
  );
}

/** Chrome, motion and the error chip for every mod item, through WP-C's decorator API. */
export const itemChromeDecorator: DynamicItemDecorator = {
  wrap: (item, children) => (
    <DynamicItemFrame key={item.key} item={item}>
      {children}
    </DynamicItemFrame>
  ),
  renderError: (item, thrown, retry) => <ItemErrorChip item={item} thrown={thrown} retry={retry} />,
  animatesLeaving: true,
};
