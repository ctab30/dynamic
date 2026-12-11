import { useAtomValue } from "@effect/atom-react";
import type { DynamicOverrideId } from "@t3tools/shared/dynamic/catalog";
import { use, type ComponentType } from "react";

import { ModBoundary } from "../runtime/ModBoundary";
import { DynamicMountSignal, ModItem } from "../runtime/ModItem";
import { safeMapProps } from "../runtime/props";
import {
  DynamicSuppressContext,
  EMPTY_OVERRIDE_CHAIN,
  overrideAtom,
  type DynamicOverrideChain,
  type DynamicRenderEntry,
} from "../store";

type WrapComponent<P> = ComponentType<P & { readonly Original: ComponentType<P> }>;

const wrapComponent = <P,>(entry: DynamicRenderEntry) =>
  entry.Component as unknown as WrapComponent<P>;

/**
 * The wraps below the outermost one, composed down to `Base`. A wrap that throws renders the rest
 * of the chain instead. Built once per chain so the inner tree keeps its component identities.
 */
function composeInnerWraps<P extends object>(
  wraps: ReadonlyArray<DynamicRenderEntry>,
  Base: ComponentType<P>,
): ComponentType<P> {
  let Next: ComponentType<P> = Base;
  for (let index = wraps.length - 1; index >= 1; index--) {
    const entry = wraps[index]!;
    const Inner = Next;
    const Wrap = wrapComponent<P>(entry);
    Next = function DynamicWrapLink(props: P) {
      return (
        <ModBoundary
          resetKeys={[entry.revision]}
          onError={entry.report}
          fallback={<Inner {...props} />}
        >
          <DynamicMountSignal itemKey={entry.key} />
          <Wrap {...props} Original={Inner} />
        </ModBoundary>
      );
    };
  }
  return Next;
}

/**
 * Makes a component overridable by mods (ENGINE_SPEC §6.2); wrap it where it is defined. The shape
 * `[before…] base-or-wrap [after…] [signals…]` never changes, so `before`, `after` and `props`
 * overrides never remount the original.
 */
export function overridable<P extends object>(
  id: DynamicOverrideId,
  Base: ComponentType<P>,
): ComponentType<P> {
  // Keyed by the wraps list, which the registry keeps while only other overrides change.
  const composed = new WeakMap<DynamicOverrideChain["wraps"], ComponentType<P>>();
  const innerOf = (wraps: DynamicOverrideChain["wraps"]) => {
    let inner = composed.get(wraps);
    if (inner === undefined) {
      inner = composeInnerWraps(wraps, Base);
      composed.set(wraps, inner);
    }
    return inner;
  };

  function Overridable(props: P) {
    const current = useAtomValue(overrideAtom(id));
    const suppressed = use(DynamicSuppressContext);
    const chain = suppressed ? EMPTY_OVERRIDE_CHAIN : current;
    const mapped = chain.props.length === 0 ? props : safeMapProps(chain.props, props);
    const itemProps = mapped as Record<string, unknown>;
    const top = chain.wraps[0];
    let main;
    if (top === undefined) {
      main = <Base key="base" {...mapped} />;
    } else {
      const Top = wrapComponent<P>(top);
      main = (
        <ModBoundary
          key={`w:${top.key}`}
          resetKeys={[top.revision]}
          onError={top.report}
          fallback={<Base {...mapped} />}
        >
          <DynamicMountSignal itemKey={top.key} />
          <Top {...mapped} Original={innerOf(chain.wraps)} />
        </ModBoundary>
      );
    }
    return (
      <>
        {chain.before.map((entry) => (
          <ModItem key={entry.key} entry={entry} props={itemProps} />
        ))}
        {main}
        {chain.after.map((entry) => (
          <ModItem key={entry.key} entry={entry} props={itemProps} />
        ))}
        {chain.props.map((entry) => (
          <DynamicMountSignal key={entry.key} itemKey={entry.key} />
        ))}
      </>
    );
  }
  Overridable.displayName = `Overridable(${id})`;
  return Overridable;
}
