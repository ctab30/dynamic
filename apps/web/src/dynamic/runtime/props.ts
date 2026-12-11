import type { DynamicPropsEntry } from "../store";

/**
 * Runs a target's `props` overrides in mod order. A mapper that throws or returns something other
 * than an object is reported and skipped, so the target still renders. Kept out of components:
 * the React Compiler skips any component with try/catch in it.
 */
export function safeMapProps<P extends object>(
  chain: ReadonlyArray<DynamicPropsEntry>,
  props: P,
): P {
  let mapped = props;
  for (const entry of chain) {
    try {
      const next = entry.map(mapped as Record<string, unknown>);
      if (next === null || typeof next !== "object" || Array.isArray(next)) {
        throw new TypeError(`A props override must return the props object, got ${typeof next}.`);
      }
      mapped = next as P;
    } catch (error) {
      entry.report(error);
    }
  }
  return mapped;
}
