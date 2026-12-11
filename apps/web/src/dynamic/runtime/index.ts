/**
 * The lazily loaded runtime chunk (docs/dynamic/ENGINE_SPEC.md §4.2). `startDynamicUi` imports it
 * once the index has a live mod or a probe arrives.
 */
export { createDynamicRuntime } from "./registry";
