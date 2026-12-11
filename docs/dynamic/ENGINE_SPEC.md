# Dynamic live mod engine: build spec v1

Base: branch `dynamic` at `98a435d242` (tag `v0.1.16-nightly.20261211.6068`). Written 2026-12-11 by the lead architect after judging two proposals: A (runtime-first) and B (agent-DX-first). Every file:line below was re-read at this HEAD. Anything not checked is marked **UNVERIFIED**.

## 0. Decisions on one screen

- **Mods are real code in the real React tree.** Agent-written TSX, CSS and behavior run on the app's own React instance, with full access to the app. There is no iframe and no sandbox. The safety net is error boundaries, quarantine, safe mode and undo.
- **Compiler: sucrase, run on the server** (from B). It is pure JS, so the server bundle inlines it with no packaging work. It keeps line numbers, so a stack line is the TSX line and no source maps are needed. `oxc-transform-react` (A's pick) works too, but it is a native binding and would need external-package, asar and staged-install work. It stays as a later upgrade behind the same `compileMod()` interface.
- **Loading: one CommonJS-wrapped blob ES module per file, plus a `require` table** (from B). This is simpler than A's per-specifier ESM shims: relative imports and cycles just work, and timers can be shadowed so they are disposed automatically. Both designs were proven in Electron 44 (§1).
- **One CSP change on desktop: add `blob:` to `script-src`.** No `unsafe-eval`. Proven necessary and sufficient (§1).
- **Contributions are declared in the manifest** (from A), checked on the server against the mod's exports and the slot and override catalogs, with did-you-mean suggestions (from B). The server can validate and describe a mod without running it, which also makes packages ready for a marketplace.
- **Overrides wrap the component where it is defined** (from A), so every consumer is covered. The wrapper keeps a stable tree shape, so the `before`, `after` and `props` modes never remount the original (from B). A crashing override falls back to the stock component.
- **State model: a draft over a saved view** (from A). A view pins `{modId, revision}`. Live changes are draft ops on top of the active view. ★ commits one op, Save commits all of them, Discard drops them. Undo and redo come from a state history log, and every mod keeps its revisions.
- **Live push: a dedicated `subscribeDynamicUi` stream** (from B). Mobile never subscribes, and the server can address individual clients for mount reports and probes. The stream carries only an index; code is fetched by content hash (from A).
- **Agent loop** (from B): `ui_mod_apply` compiles, returns diagnostics with code frames, publishes, then **waits up to 4 s for the user's client to report the result**: mounted or not, runtime errors mapped to TSX lines, CSS selectors that matched nothing, and class names that have no CSS. `ui_inspect` lets the agent see the result.
- **Tool prefix `ui_`** (from A). `dynamic_tool` is already a provider term (`packages/contracts/src/orchestrationV2.ts:1533,2354`).
- **Mods load only from the local environment**, through the same gate the theme uses (`localEnvironmentIdAtom`). A server you only connect to can never run code in your client.
- **Zero cost with no mods.** Slots read an empty shared array. Overrides render the base component. The runtime chunk is imported only when the live set is non-empty.

### Verdict by area

| Area           | Winner                                                                                                             | Why                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Compiler       | B (sucrase)                                                                                                        | Bundles into `bin.mjs` with no packaging work; preserves lines. A's React Compiler memoization is not needed for small mods. |
| Module loading | B (CJS + require)                                                                                                  | Fewer moving parts than A's ESM shims; relative imports and cycles work; timer shadowing.                                    |
| Manifest       | A (declared `contributes`)                                                                                         | Validated without running code; describes the mod for views and the marketplace.                                             |
| Seam placement | A (wrap at definition)                                                                                             | Covers every consumer. B's import swap misses any consumer nobody remembered.                                                |
| Seam modes     | B (`before`/`after`/`props` do not remount)                                                                        | A's wrapper changes tree shape and remounts the original, which loses focus and scroll.                                      |
| Anchors        | A (any selector, warn if unstable)                                                                                 | "Change anything" needs more than the registered hooks.                                                                      |
| State model    | A (draft over view, history log) + B (per-mod revisions, ✕ reverts a pending update)                               |                                                                                                                              |
| Live push      | B (own stream) + A (index only, bundles by hash)                                                                   | Targeted probes and acks; small wire.                                                                                        |
| Agent feedback | B (`ui_inspect`, hints, `edits`, idempotency)                                                                      |                                                                                                                              |
| Storage        | A (server-backed `useModState`)                                                                                    | Remote clients see the same state.                                                                                           |
| Tailwind gap   | New                                                                                                                | The client reports classes with no CSS in the mount result. B's safelist was rejected: it adds CSS to every user's bundle.   |
| Motion         | A's view-transition wave + B's budgets (≤6 concurrent, no blur on large elements, backdrop blur off until settled) |                                                                                                                              |

## 1. Facts this spec relies on (checked this session)

1. **Blob modules under the desktop scheme.** I ran Electron **44.10.1** (Chrome 152) from `apps/desktop/node_modules/electron`. The scheme was registered with the same privileges as `t3code://` (`ElectronProtocol.ts:116-139`: standard, secure, supportFetchAPI, corsEnabled, stream, codeCache), and served with the app's exact CSP.
   - With today's `script-src` (`ElectronProtocol.ts:78-84`), `import(blob:…)` is **blocked** ("violates … script-src").
   - With `blob:` added, both the ESM-shim and the CJS-wrapper designs **load and run**. Blob URLs have the form `blob:dyntest://app/<uuid>`.
   - `//# sourceURL=dynamic-mod://pulse/7/index.tsx` **appears in `error.stack`**, and as `event.filename` plus `lineno` on `window` `error` events for async throws. Error attribution therefore needs no blob-URL map.
   - `document.adoptedStyleSheets` works under that CSP (`style-src 'unsafe-inline'`).
   - The test is in Appendix A. **Not yet run against a packaged `.app`**; the scheme mechanics are the same (`protocol.handle`). WP-F adds that check.
2. **Compilers** (run with Node 26):
   - sucrase 3.35.1 (in the lockfile at `pnpm-lock.yaml:14068`, pulled in by another package): TSX to ESM and to CJS in about 7 ms cold. **Line count kept** (20 lines in, 20 out). Syntax errors throw with `loc {line, column}`. Its `dist/index.js` does not import `commander`, `pirates`, `mz` or `tinyglobby` (only `cli.js` and `register.js` do), so `commander` being a runtime external (`scripts/lib/cli-external-packages.ts:21`) does not matter.
   - `oxc-transform-react@0.156.0` works and gives React Compiler output and codeframes, but it is a native binding. Only the darwin-arm64 binding is in the store, plus a WASI file.
   - The server bundle inlines every dependency that is not listed as external (`apps/server/vite.config.ts:143`, `alwaysBundle: shouldBundleCliDependency`).
3. **`es-module-lexer@3.0.5`** returns `{specifier, start, end}` for imports and `{name}` for exports. A's `{n, s, e}` field names belong to the older API. It inlines its wasm.
4. **Web served by the server** sends only `frame-ancestors 'none'` (`apps/server/src/http.ts:909`). `apps/web/index.html` has no CSP meta. The Vite dev server has no CSP.
5. **One React instance.** `apps/web/vite.config.ts:479` sets `dedupe: ["react", "react-dom"]`. React is 19.3.0 (`pnpm-workspace.yaml:87`). The app compiles with `react({ compiler: true })` (`:435`).
6. **`RenderErrorBoundary`** (`components/RenderErrorBoundary.tsx`) has no `componentDidCatch`, so it cannot report errors. The engine gets its own `ModBoundary`.
7. **A new right-panel kind touches 6 files**, not the 2 that A counted: `rightPanelStore.ts`, `components/RightPanelTabs.tsx`, `closedViewStore.ts`, `reopenClosedView.ts`, `components/ReopenClosedViewShortcut.tsx`, `lib/copyThreadReference.ts` (all under `apps/web/src`).
8. **The working tree has another engineer's uncommitted isolation edits** in `ElectronProtocol.ts`, `packages/contracts/src/ipc.ts`, `packages/shared/package.json` and others. Land them before WP-A and WP-F, which edit the same files.

## 2. Architecture

```
 agent (any provider) ──MCP──► ui_* toolkit ──► DynamicUiService ◄── dynamicUiCommand (✕ ★ Save Discard Undo)
                                                  │  compileMod() (sucrase + es-module-lexer)
                                                  │  <stateDir>/dynamic/  (state.json, history.jsonl, mods/, storage/)
                                                  ▼
                               subscribeDynamicUi stream: {index} {probe} {storage}
                                                  │   (local environment only)
                     web/desktop client ──────────┘
   startDynamicUi() ─► index atoms ─► (live set non-empty) import("./dynamic/runtime")
        loader: dynamicUiGetBundle(hash) → blob import → wrapper(require, …) → exports
        registry: slots · overrides · anchors · panels · pages · commands · effects · css sheets
        <DynamicSlot>, overridable(), <DynamicHost/> render inside ModBoundary + ItemChrome + motion
        reports: Mounted / Errors / ProbeReply ─► dynamicUiReport ─► ui_mod_apply result, quarantine
```

Mental model, for anyone new to it: a **view** is a saved commit, the **draft** is the working tree, ★ commits one file, and **Save as view** commits everything.

## 3. Mod package format

A mod is **one user-visible change** ("a Pulse panel"). ✕ and ★ always act on a whole mod. One package format is used for storage, export and the future marketplace.

```ts
// packages/contracts/src/dynamicUi.ts (Effect Schema; types shown)
type ModId = string; // /^[a-z0-9][a-z0-9-]{1,47}$/ ; marketplace later: "author/name"
type SlotId = (typeof DYNAMIC_SLOTS)[number]["id"]; // §6.1
type OverrideId = (typeof DYNAMIC_OVERRIDES)[number]["id"]; // §6.2
type Capability =
  | "threads.read"
  | "projects.read"
  | "navigate"
  | "storage"
  | "thread.send"
  | "thread.create"
  | "thread.manage"
  | "network"
  | "internal";

type Contribution =
  | { kind: "slot"; slot: SlotId; export: string; order?: number }
  | {
      kind: "override";
      target: OverrideId;
      mode: "before" | "after" | "props" | "wrap" | "replace";
      export: string;
      order?: number;
    }
  | {
      kind: "anchor";
      selector: string;
      placement: "prepend" | "append" | "before" | "after";
      export: string;
      limit?: number;
    } // limit ≤ 50
  | { kind: "panel"; id: string; title: string; icon?: string; export: string; openOnAdd?: boolean } // default openOnAdd true
  | {
      kind: "page";
      id: string;
      title: string;
      icon?: string;
      nav?: "sidebar" | "none";
      export: string;
    }
  | { kind: "command"; id: string; title: string; keywords?: string[]; export: string }
  | { kind: "effect"; export: string }
  | { kind: "settings"; export: string };
// CSS is implied by manifest.css. Contribution key = `${kind}:${slot|target|selector|id}:${export}`.

interface DynamicModManifest {
  id: ModId;
  name: string; // ≤ 60 chars
  description?: string; // ≤ 280
  author?: { name: string; url?: string };
  version: string; // author semver, default "0.1.0"; the local revision is separate
  engine: string; // host API range, e.g. "^1.0.0"
  entry: string; // default "mod.tsx"
  css?: string; // e.g. "mod.css"
  preview?: string; // png path inside files, ≤ 256 KB
  capabilities: Capability[]; // recomputed by the compiler; in an imported package it is the author's claim
  contributes: Contribution[]; // ≥ 1, unless css is set
}

interface DynamicModPackage {
  // dynamic-mod.json
  format: "dynamic.mod/1";
  manifest: DynamicModManifest;
  files: Record<string, string>; // utf-8 text; preview as "data:image/png;base64,…"
  integrity: string; // "sha256-…" over canonical JSON of manifest+files
}

interface DynamicViewPackage {
  // dynamic-view.json
  format: "dynamic.view/1";
  name: string;
  description?: string;
  theme?: EnvironmentThemeFile; // embedded, so the view carries its theme; optional
  mods: DynamicModPackage[];
  integrity: string;
}
```

- **Compiled code is never part of a package.** Import always recompiles against the local engine.
- **Locally only:** `origin: { kind: "agent" | "user" | "import"; threadId?: string; model?: string; at: string }`. It records where a mod came from. Only `author` is exported.
- **Caps:**

| Item                  | Limit                                      |
| --------------------- | ------------------------------------------ |
| Source per mod        | 256 KB, ≤ 12 files (`.tsx .ts .css .json`) |
| Compiled per mod      | 512 KB                                     |
| CSS                   | 128 KB                                     |
| Preview               | 256 KB                                     |
| Mods in the library   | 200                                        |
| Live mods             | 40                                         |
| `useModState` per mod | 64 KB                                      |

## 4. Compile and load pipeline

### 4.1 Server compile: `compileMod()` in `apps/server/src/dynamic/DynamicModCompiler.ts`

Input: manifest and files. Output: `CompileResult = { ok, diagnostics[], warnings[], capabilities[], contributions[], bundle?: { hash, files: Record<path, code>, css: string | null, exports: string[] } }`.

1. **Validate the manifest** with Effect Schema: ids, sizes and caps.
2. **ESM pass** for every `.ts`/`.tsx` file: `sucrase.transform(src, { transforms: ["typescript", "jsx"], jsxRuntime: "automatic", production: true, disableESTransforms: true, filePath })`.
   - `production: true` always targets `react/jsx-runtime`, which exists in both dev and prod React.
   - A thrown error becomes `Diagnostic { severity: "error", code: "E_SYNTAX", file, line, column, message, frame }`. The frame is a 3-line code frame built from the source lines.
3. **es-module-lexer** over the ESM output gives the import specifiers and the export names. Named imports are read from the import statement text with a small parser.
4. **Specifier allowlist.** Anything else is `E_IMPORT_UNKNOWN_MODULE`, with a did-you-mean suggestion.

| Specifier                                 | Resolves to                                                            | Capability        |
| ----------------------------------------- | ---------------------------------------------------------------------- | ----------------- |
| `react`, `react/jsx-runtime`, `react-dom` | The app's own modules                                                  | none              |
| `@dynamic/host`                           | Curated, versioned API (§5)                                            | Per export (§9.6) |
| `@dynamic/ui/<name>`                      | `apps/web/src/components/ui/<name>.tsx`                                | none              |
| `@dynamic/icons`                          | lucide-react, loaded lazily                                            | none              |
| `@effect/atom-react`                      | The app's copy                                                         | none              |
| `@dynamic/app/<path>`                     | Any app module under `components/`, `state/`, `hooks/`, `lib/`, `rpc/` | `internal`        |
| `./x`, `../x`                             | Another file in the same mod                                           | none              |

5. **Named-import check.** Names imported from `@dynamic/host`, `@dynamic/ui/*`, `@dynamic/icons` and `@dynamic/app/*` are checked against `HOST_MANIFEST` (`packages/shared/src/dynamic/hostManifest.generated.ts`, §5.3). A missing name is `E_HOST_EXPORT_MISSING`, with up to 3 suggestions by edit distance.
6. **Contribution checks:**
   - Every `contributes[].export` must be an export of the entry file (`E_EXPORT_MISSING`).
   - `slot` and `target` must exist in the catalog (`E_UNKNOWN_SLOT`/`E_UNKNOWN_TARGET`, with did-you-mean).
   - `chat.composer` does not allow `replace` (`E_MODE_NOT_ALLOWED`).
   - An anchor selector that is not in `THEME_CSS_HOOKS` or `DYNAMIC_ANCHOR_HOOKS` gets `W_UNSTABLE_SELECTOR`.
7. **CJS pass:** the same options plus the `"imports"` transform. Wrap each file so that the code starts on line 1:
   ```js
   export default function(require,exports,module,setTimeout,setInterval,clearTimeout,clearInterval,requestAnimationFrame,cancelAnimationFrame){<cjs>
   }
   //# sourceURL=dynamic-mod://<modId>/<revision>/<path>
   ```
8. **CSS:** size cap only. `themeCssLoadsRemoteFiles` (`packages/shared/src/themeCss.ts:110`) adds the `network` capability. The client sanitizes.
9. **Static scans** produce warnings (never errors):
   - `W_DESKTOP_BRIDGE` (`desktopBridge`)
   - `W_EVAL` (`eval`, `new Function`)
   - `W_NETWORK` (`fetch(`, `WebSocket`, `EventSource`, `XMLHttpRequest`), which also adds `network`
   - `W_APP_STORAGE` (`localStorage` with a `t3code` key)
   - `W_LOOPING_ANIMATION` (`infinite` in CSS)
10. **Capabilities** = the union from imports, host names (§9.6) and the scans.
11. **Hash** = `sha256(compilerVersion + HOST_MANIFEST.hash + canonical(files) + canonical(contributes))`. If it equals the head revision's hash, return `unchanged: true`.

Compiled output is stored with the revision and rebuilt lazily when `compilerVersion` or `HOST_MANIFEST.hash` changes. Import `sucrase` **statically** in the service layer. The packaged afterPack step already boots the packaged server (`scripts/prepare-server-compile-cache.cjs`), so a bundling mistake fails the build there.

### 4.2 Client load: `apps/web/src/dynamic/runtime/loader.ts`

1. The index lists live mods as `{id, revision, bundleHash, contributes, capabilities}`. Fetch missing bundles with `dynamicUiGetBundle({hash})` and cache them in memory by hash.
2. **Preload** async targets so that `require` can stay synchronous:
   - `@dynamic/app/*` through the lazy `import.meta.glob` map.
   - `@dynamic/icons` through a single `import("lucide-react")`.
   - `@dynamic/ui/*` through the same glob; these are already in the main chunk.
3. For each file, run `import(URL.createObjectURL(new Blob([code], {type: "text/javascript"})))` and keep the namespace's `default`. Revoke the URL after the import settles.
4. Evaluate the entry with a per-mod `require(spec)`:
   - Host specifiers come from the host module table.
   - `@dynamic/host` is **bound to the mod**: capability checks, storage and `useMod()` know who is calling.
   - Relative paths are evaluated lazily and cached, CJS-style.
   - The shadowed timers are wrappers that track their ids for disposal.
5. **Link check.** Each `contributes[].export` must be a function, or a component for render kinds. A missing one is a `load` error.
6. **Atomic swap.** The new revision is fully loaded and linked before one registry write replaces the old revision's records. Then the old revision is disposed. **A failed update keeps the previous revision live** and reports the error.

### 4.3 Dev vs packaged

| Path                                           | Server compiler                                                                         | Client                              | CSP                        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------- |
| `vp run dev`, browser                          | sucrase from `node_modules`                                                             | Vite dev, deduped React             | none                       |
| Desktop dev (`t3code-dev://app` proxy to Vite) | same                                                                                    | same                                | desktop CSP, needs `blob:` |
| Packaged Dynamic.app                           | sucrase inlined in `app.asar/apps/server/dist/bin.mjs`, run with `ELECTRON_RUN_AS_NODE` | built assets from `protocol.handle` | desktop CSP, needs `blob:` |
| Remote browser served by Dynamic's server      | same server                                                                             | built assets over HTTP              | none                       |

The CSP change is in `makeDesktopContentSecurityPolicy` (`apps/desktop/src/electron/ElectronProtocol.ts:74-102`): add `"blob:"` to `scriptSources`. Update the exact-string assertion at `ElectronProtocol.test.ts:295`. `worker-src` already allows `blob:`. Risk added: little, because `'unsafe-inline'` is already allowed.

## 5. Host API

### 5.1 `@dynamic/host` (engine 1.0.0)

The types live in `packages/shared/src/dynamic/hostApi.ts` (types only). The web implementation in `apps/web/src/dynamic/host/index.ts` is checked with `satisfies DynamicHostApi`. The adapters wrap upstream code, so an upstream rename touches only the adapter. They return stable DTOs, never raw `EnvironmentThreadShell`.

```ts
import type { ComponentType, ReactNode } from "react";

export const ENGINE_VERSION: "1.0.0";

// identity and lifecycle
export interface ModContext {
  readonly id: string;
  readonly revision: number;
  readonly signal: AbortSignal;                 // aborts on unload or update
  log(...args: unknown[]): void;                // → ui_mod_status
  reportError(error: unknown): void;
}
export function useMod(): ModContext;

// refs and DTOs
export interface ThreadRef { readonly environmentId: string; readonly threadId: string }
export interface ProjectRef { readonly environmentId: string; readonly projectId: string }
export type ThreadStatus =
  | "working" | "pending_approval" | "awaiting_input" | "plan_ready" | "completed" | "error" | "idle";
export interface ThreadSummary {
  readonly ref: ThreadRef; readonly title: string; readonly status: ThreadStatus;
  readonly projectRef: ProjectRef | null; readonly projectName: string | null;
  readonly createdAt: string; readonly updatedAt: string; readonly archived: boolean;
}
export interface ProjectSummary { readonly ref: ProjectRef; readonly name: string; readonly path: string | null }

// data hooks (capability threads.read / projects.read)
export function useProjects(): ReadonlyArray<ProjectSummary>;
export function useThreadSummaries(options?: {
  scope?: "visible" | "all" | "running"; projectRef?: ProjectRef;
}): ReadonlyArray<ThreadSummary>;
export function useThread(ref: ThreadRef | null): ThreadSummary | null;
export function useCurrentThread(): ThreadSummary | null;
export function useCurrentProject(): ProjectSummary | null;
export function useLastAssistantText(ref: ThreadRef | null): string | null;
export function useRoute(): { readonly pathname: string };
export function readThreads(): ReadonlyArray<ThreadSummary>;          // non-React
export function subscribeThreads(listener: () => void): () => void;

// actions
export interface HostActions {
  openThread(ref: ThreadRef): void;                                     // navigate
  navigate(to: string): void;                                           // navigate
  openPanel(panelId: string): void;                                     // this mod's panel; navigate
  openPage(pageId: string): void;                                       // navigate
  openSettings(path?: string): void;                                    // navigate
  runCommand(commandId: string): void;                                  // palette command id
  sendMessage(ref: ThreadRef, text: string): Promise<void>;             // thread.send (ask)
  newThread(input: { projectRef: ProjectRef; message?: string }): Promise<ThreadRef | null>; // thread.create (ask)
  toast(input: { title: string; description?: string; tone?: "info" | "success" | "warning" | "error" }): void;
  confirm(input: { title: string; description?: string; confirmLabel?: string; destructive?: boolean }): Promise<boolean>;
  copy(text: string): Promise<void>;
}
export const actions: HostActions;

// theme and motion
export function useTheme(): { readonly appearance: "light" | "dark"; readonly themeId: string | null;
  readonly tokens: Readonly<Record<string, string>> };   // role → CSS var name, e.g. "accent" → "var(--app-theme-accent)"
export function useReducedMotion(): boolean;
export const motion: {
  emerge(el: Element, options?: { from?: Element | DOMRect }): Promise<void>;
  melt(el: Element): Promise<void>;
  wave(target?: Element | DOMRect): Promise<void>;
};
export function Emerge(props: { children: ReactNode; delayMs?: number }): ReactNode;

// state
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export function useModState<T extends Json>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void]; // server, storage
export function useDeviceState<T extends Json>(key: string, initial: T): [T, (next: T) => void];               // localStorage

// events and disposal
export interface HostEvents {
  "thread.status": { ref: ThreadRef; status: ThreadStatus; previous: ThreadStatus | null };
  "turn.completed": { ref: ThreadRef };
  "route.change": { pathname: string };
}
export function on<K extends keyof HostEvents>(event: K, listener: (payload: HostEvents[K]) => void): () => void;
export function listen(target: EventTarget, type: string, listener: EventListener, options?: AddEventListenerOptions): () => void;

// atoms bound to the app registry
export { useAtomValue, useAtomSet } from "@effect/atom-react";

// contribution prop types
export type SlotProps<S extends string = string> = { slot: S; context: SlotContext };
export interface SlotContext { threadRef?: ThreadRef; isDraft?: boolean }
export type OverrideProps<P> = P & { Original: ComponentType<P> };       // wrap / replace
export type PropsMapper<P> = (props: P) => P;                           // props
export type Setup = (host: DynamicHostApi) => void | (() => void) | Promise<void | (() => void)>;
export type Command = (host: DynamicHostApi) => void | Promise<void>;
export interface DynamicHostApi { /* every export above, for setup and commands */ }
```

Sources behind the adapters (all verified):

| Adapter                  | Upstream source                                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data hooks               | `apps/web/src/state/entities.ts` (`useProjects` :104, `useThreadShells` :116, `useVisibleThreadShells` :133, `useThreadShell` :162, `useThreadProjection` :190) |
| Thread status            | `resolveThreadStatusPill` (`components/Sidebar.logic.ts:1272`)                                                                                                  |
| `openThread`             | `buildThreadRouteParams` (`threadRoutes.ts:63`)                                                                                                                 |
| `sendMessage`            | `startThreadTurn` with `dispatchMode: "queue"` (`components/ChatView.tsx:622,2237-2244`)                                                                        |
| `newThread`              | `useNewThreadHandler` (`hooks/useHandleNewThread.ts:95`)                                                                                                        |
| `confirm`                | `requestConfirmDialog` (`confirmDialog.ts:65`)                                                                                                                  |
| `useReducedMotion`       | `usePanelAnimationSettings` (`panelAnimations.ts:35`)                                                                                                           |
| Navigation outside React | The `AppRouter` from `startAppServices` (`appInit.tsx:265`)                                                                                                     |

### 5.2 `@dynamic/ui`, `@dynamic/icons`, `@dynamic/app`

- **`@dynamic/ui/<name>`** maps to `components/ui/<name>.tsx`: button (has `variant="glass"`, `button.tsx:65`), badge, input, switch, menu, popover, dialog, select, scroll-area, separator, skeleton, spinner, kbd, empty, alert, toggle-group, plus the `SharedTooltipTrigger` export. There is also an engine-owned `@dynamic/ui/glass` (`Glass`, `Pill`, `Stat`).
- **`@dynamic/icons`** gives PascalCase lucide names. The specifier preloads one lazy `import("lucide-react")` chunk. **UNVERIFIED** chunk size; measure it.
- **`@dynamic/app/<path>`** is a lazy `import.meta.glob` over `../components/**/*.{ts,tsx}`, `../state/**/*.ts`, `../hooks/**/*.ts`, `../lib/**/*.ts` and `../rpc/**/*.ts`, excluding `*.test.*`, `*.browser.*` and `*.stories.*`.
  - Module identity is the app's own, so stores are real singletons.
  - It needs the `internal` capability.
  - The guide says to prefer `@dynamic/host`, because internals break when T3 syncs.

### 5.3 Generated host manifest

`scripts/dynamic-host-manifest.ts` (run as `vp run dynamic:manifest`, with `--check` in CI like `i18n:check`) writes `packages/shared/src/dynamic/hostManifest.generated.ts`. It contains:

- `HOST_TYPES`: the `.d.ts` text of `hostApi.ts`, which `ui_guide topic:"api"` returns.
- The export names for each allowed specifier. `components/ui/*` and the `@dynamic/app` paths are read with `oxc-parser`, which is in the tree.
- `hash`.

This file is how the server validates imports without having the web sources at runtime.

## 6. Injection mechanisms

### 6.1 Slots: `<DynamicSlot name="…" context={…}/>`

A slot reads `slotAtom(name)` from `appAtomRegistry` (`rpc/atomRegistry.ts:5`). With no contributions it returns a shared frozen empty array and renders nothing. Each contribution renders as `<ModItem>`, which is a frame plus `ModBoundary`, item chrome and motion.

| Slot id                | Context                | Insert at (apps/web/src)                                                                                                                                                               |
| ---------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app.overlay`          | none                   | `routes/__root.tsx:228`, beside `<ThreadPopoutHost />`. It also mounts `<DynamicHost/>` (portals, chrome layer, pending bar on non-chat routes, safe-mode banner).                     |
| `sidebar.top`          | none                   | `components/Sidebar.tsx:3447`, after `<SidebarChromeHeader …/>`                                                                                                                        |
| `sidebar.footer`       | none                   | `components/sidebar/SidebarChrome.tsx:323-328`, last child of the pill stack `div`                                                                                                     |
| `sidebar.nav`          | none                   | `components/sidebar/SidebarChrome.tsx:305-310`, after the Usage item. Mod pages with `nav: "sidebar"` and the engine's Views item.                                                     |
| `chat.header.trailing` | `{threadRef}`          | `components/chat/ChatHeader.tsx:430`, after `GuestShareIndicator`                                                                                                                      |
| `chat.banner`          | `{threadRef}`          | `components/ChatView.tsx:4042`, beside `<ChatBannerLane>`                                                                                                                              |
| `composer.above`       | `{threadRef, isDraft}` | `components/ChatView.tsx:4212`, inside `[data-chat-composer-stack]`, as an `absolute bottom-full` layer. Hidden in the draft-hero state, where the pending bar moves to `app.overlay`. |
| `thread.row.trailing`  | `{threadRef}`          | `components/sidebar/SidebarThreadRow.tsx:1785` and `:2073` (both row roots)                                                                                                            |

Surfaces that are not slots:

- **`panel`**: new right-panel kind `"dynamic"` with surface `{ id: \`dynamic:${string}\`, kind: "dynamic", modId, panelId }`. Add it to `RIGHT_PANEL_KINDS` (`rightPanelStore.ts:24-38`) and to the union (`:52+`). Then add a `case "dynamic"`that delegates to`dynamic/slots/DynamicPanelSurface.tsx` in:
  - `components/RightPanelTabs.tsx:663` (content) and `:757` (icon and title)
  - `closedViewStore.ts`, `reopenClosedView.ts`, `components/ReopenClosedViewShortcut.tsx`, `lib/copyThreadReference.ts`
  - A persisted surface whose mod is gone renders the empty state "This panel's mod was removed".
- **`page`**: new route `routes/_chat.m.$modId.$.tsx`. Add `^/m/` to `isSidebarUtilityPage` (`components/sidebar/mainAppLocation.ts:17-21`). If the current route belongs to a removed mod, navigate to `/`.
- **`command`**: `useDynamicPaletteItems()` at the top of `OpenCommandPaletteDialog` (`components/CommandPalette.tsx:462`), with its items spread into `actionItems` (`:1551`).
- **`settings`**: rendered by the engine's mod detail page (§11). No upstream edit.

### 6.2 Overrides: `overridable(id, Base)`

**Placement.** Rename the declaration to `<Name>Base` and add one export line. Example: `const ChatHeaderBase = memo(function ChatHeader(…){…}); export const ChatHeader = overridable("chat.header", ChatHeaderBase);`. That is a 2-line diff per target. The React Compiler still sees the original named component, and `reactCompilerCoverage.test.ts` guards it.

| Override id            | Component (apps/web/src)                                                      | Modes                                   |
| ---------------------- | ----------------------------------------------------------------------------- | --------------------------------------- |
| `chat.header`          | `components/chat/ChatHeader.tsx:80`                                           | all                                     |
| `chat.composer`        | `components/chat/ChatComposer.tsx:688`                                        | before, after, props, wrap (no replace) |
| `chat.canvas`          | `components/chat/ChatCanvas.tsx:49`                                           | all                                     |
| `chat.timeline`        | `components/chat/MessagesTimeline.tsx:373`                                    | before, after, props, wrap              |
| `sidebar.root`         | `components/Sidebar.tsx:973` (default export)                                 | all                                     |
| `sidebar.header`       | `components/sidebar/SidebarChrome.tsx:48`                                     | all                                     |
| `sidebar.brand`        | `components/sidebar/SidebarChrome.tsx:188` (`SidebarBrandMark`, module-local) | all                                     |
| `sidebar.footer`       | `components/sidebar/SidebarChrome.tsx:320`                                    | all                                     |
| `sidebar.threadRow`    | `components/sidebar/SidebarThreadRow.tsx:817`                                 | all (hot path, measure)                 |
| `home`                 | `routes/_chat.index.tsx:25` (`ChatIndexRouteView`; wrap at `component:`)      | all                                     |
| `home.noProjects`      | `components/NoProjectsHero.tsx:14`                                            | all                                     |
| `workspace.pageHeader` | `components/WorkspacePageHeader.tsx:6`                                        | all                                     |
| `rightPanel.tabs`      | `components/RightPanelTabs.tsx:1292` (ref is a prop in React 19)              | before, after, props, wrap              |

**Render shape** (`apps/web/src/dynamic/slots/overridable.tsx`). The wrapper always returns the same shape, so `Base` keeps its place:

```tsx
<Fragment>
  {before.map(c => <ModItem key={c.key} …/>)}
  {wrapOrReplace
    ? <ModBoundary key={`w:${top.key}`} fallback={<Base {...mapped}/>}><Top {...mapped} Original={Next}/></ModBoundary>
    : <Base key="base" {...mapped}/>}
  {after.map(c => <ModItem key={c.key} …/>)}
</Fragment>
```

- `mapped` is `safeMapProps(chain, props)`, a plain non-component function in `runtime/props.ts`. A throwing mapper is reported and the original props are used. Keeping it out of render keeps the React Compiler happy.
- `before`, `after` and `props` changes never remount `Base`. Adding or removing a `wrap`/`replace` does; the guide ranks those last.
- Wraps chain in mod order. `replace` means "does not render `Original`".
- A crashing `wrap`/`replace` falls back to the stock `Base`, not to an error box.

**Drift guard.** `apps/web/src/dynamic/catalog.test.ts` greps the source for each `<DynamicSlot name="<id>"` and `overridable("<id>"` in the shared catalog (`packages/shared/src/dynamic/catalog.ts`), in the same style as `THEME_CSS_HOOKS`. An upstream sync that drops one fails CI.

### 6.3 Anchors: any element, by selector

- One `MutationObserver` on `document.body` (`childList`, `subtree`). It exists only while anchor contributions exist, and is batched once per animation frame.
- For each anchor: `querySelectorAll(selector)`, capped at `limit` (≤ 50).
- For each match, keep a `<div data-dynamic-mount="<modId>:<key>" style="display:contents">` at the chosen placement, and portal `<ModItem>` into it from `<DynamicHost/>`. Portals keep React context. The mount is re-created when React replaces the anchor.
- Stable hooks are `THEME_CSS_HOOKS` (`packages/shared/src/themeCss.ts:119-152`) plus `DYNAMIC_ANCHOR_HOOKS`: `[data-sidebar]`, `[data-chat-canvas]`, `[data-chat-composer-stack]`, `[data-workspace-area]`, `[data-toolbar-control]`. Any other selector works but gets a warning.

### 6.4 CSS

- One constructed `CSSStyleSheet` per mod, appended to `document.adoptedStyleSheets` after the theme sheet, and **unlayered**. Much of `index.css` is unlayered too, and unlayered mod CSS that comes later wins.
- **Sanitize** with the theme pipeline. Export `sanitizeThemeCss(sheet, css)` from `apps/web/src/themeCss.ts`, wrapping the file-private `withoutFetchingShorthands` (`:60`) and `stripFetches` (`:83`). Skip it when the mod has the `network` capability and the policy allows it.
- **Pop-outs:** add `subscribeDynamicSheets` and mirror the sheets where `threadPopoutStore.ts:113-115` copies the theme sheet.

### 6.5 Effects

- `setup(host)` runs in a try/catch and may return a disposer, or a promise of one. Async setup has a 5 s timeout.
- On unload: the disposer runs, `signal.abort()` fires, the shadowed timers are cleared, and `listen`/`on` subscriptions are removed. Each step has its own try/catch.

### 6.6 How each kind reverts

| Kind                                 | Removal                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| slot, panel, page, command, settings | Record deleted after the melt animation. Open panels close. A page route goes to `/`.    |
| override                             | Dropped from the chain; the wrapper renders `Base` (restyle wave).                       |
| anchor                               | Portal unmounted, mount node removed, observer stopped when none are left.               |
| css                                  | Sheet removed from `adoptedStyleSheets` and from pop-outs.                               |
| effect                               | Disposer, `signal.abort()`, timers cleared.                                              |
| module                               | Blob URL revoked. The module record stays until reload (bounded leak, one per revision). |

A registry-invariant browser test checks that after unloading everything there are no `[data-dynamic-mount]` nodes, no extra adopted sheets, no live timers and an empty registry.

## 7. Server

### 7.1 `DynamicUiService` in `apps/server/src/dynamic/DynamicUi.ts`

It follows the structure of `environmentTheme.ts`: a `Ref` plus `seq`, `PubSub.sliding(1)` (`:348`), staged atomic writes under a `Semaphore` (`:352,:415`), and a layer merged beside `EnvironmentTheme.layer` (`server.ts:833`). There is no `fs.watch`. The directory is `dynamicDir: join(stateDir, "dynamic")`, added next to `environmentThemesDir` (`config.ts:43,167`). For Dynamic.app this resolves under its own home, so `~/.t3` is never touched.

```
dynamic/state.json        { version, seq, activeViewId, views[], draft[], disabled[], quarantine{}, modsEnabled,
                            agentsMayChangeUi, policies }
dynamic/history.jsonl     { seq, at, actor: {kind: "user"|"agent", threadId?}, label, before, after }  (cap 500)
dynamic/mods/<id>/mod.json            { id, headRevision, origin, createdAt }
dynamic/mods/<id>/rev-<n>/manifest.json, files/<path>, compiled.json, meta.json
dynamic/storage/<id>.json
```

**State model**

```ts
interface DynamicView {
  id: string;
  name: string;
  builtIn?: "original";
  pins: { modId: string; revision: number }[];
  themeId?: string;
  createdAt: string;
  updatedAt: string;
}
type DraftOp = {
  op: "add" | "update" | "remove";
  modId: string;
  revision?: number;
  at: string;
  actor: { kind: "user" | "agent"; threadId?: string };
};
```

- **Live set** = active view pins, with draft ops applied, minus `disabled` and minus `quarantine`. It is empty when `modsEnabled` is false. The built-in `original` view pins nothing, cannot be deleted or renamed, and is always listed first.
- **Agent apply.** A new mod becomes `draft add`. A kept mod becomes `draft update` at the new revision, so a view is always a reproducible snapshot.
- **★ Keep** folds one mod's op into the active view. If the active view is Original, it creates "View N", copies the pins, activates it, and shows a toast with a Rename link.
- **Clicking a filled ★ (un-keep)** removes the pin and adds `draft add`. The item stays visible as an unsaved change.
- **✕ depends on state:**
  - pending add: the op is dropped and the item melts.
  - pending update: the op is dropped and the item reverts to the pinned revision with a wave.
  - kept: a `draft remove` is added and the item melts. The bar counts it, and Discard brings it back.
- **Save as view** folds every op into the active view, or into a new named view (always a new one when the active view is Original).
- **Discard** clears the draft (scene change).
- **Switching view** needs an empty draft. The UI asks: Save to current view / Discard / Cancel. The agent passes `draft: "save" | "discard"` or gets an error telling it to ask the user.
- **Views can carry `themeId`.** Switching calls `EnvironmentThemeService.apply`.
- **The draft is persisted**, so unsaved changes survive a restart and still show ✕/★.
- **Undo/redo.** Every mutation appends `{before, after}` of the core state, which is only ids and numbers. Undo restores `before` and is itself logged, which gives redo.
- **Revision restore.** `restore(modId, revision)` adds `draft update` at that revision.
- **Garbage collection** keeps every revision referenced by a view, the draft, the history window, or the newest 50 revisions of a mod.
- **Concurrency.** All mutations run under one semaphore and bump `seq`. `ui_mod_apply` takes `baseRevision`: a stale one returns `E_CONFLICT` naming the head revision. This protects a ✕ or ★ the user made between agent calls.

**Service methods.** Every method uses `Effect.fn("DynamicUi.<op>")`. The MCP tools and the WS commands call the same methods, as AGENTS.md requires.

- Mods: `applyMod`, `removeMod`, `keep`, `unkeep`, `revertPending`, `setDisabled`, `deleteMod`, `restoreRevision`, `unquarantine`
- Views and draft: `discardDraft`, `saveView`, `switchView`, `renameView`, `duplicateView`, `deleteView`
- History: `undo`, `redo`
- Settings: `setModsEnabled`, `setAgentsMayChangeUi`, `setPolicy`
- Packages: `importPackage`, `exportPackage`
- Reads: `getBundle`, `getSource`, `status`, `streamIndex`
- Reports: `recordReport`
- Storage: `storageGet`, `storageSet`
- Probes: `probe`
- Agent wait: `awaitMount`

**Quarantine.** 3 errors from the same revision within 60 s, counted only from sessions that hold `AuthSettingsWriteScope`, put the mod in `quarantine`. Every client unloads it, and the agent sees the reason in `ui_mod_status`. It returns with a new revision or with Retry (`unquarantine`).

### 7.2 MCP toolkit: `apps/server/src/mcp/toolkits/ui/{tools,handlers}.ts`

Model it on `toolkits/theme/*`:

- `reads` for `ui_guide`, `ui_mod_status` and `ui_inspect`.
- `writesEnvironment` plus `ThreadCommandExecutor.withLock` for the rest, as `theme/handlers.ts:81-83` does.
- Writes fail with "The user turned off agent changes to the interface in Settings, Dynamic." when `agentsMayChangeUi` is false.

**Descriptions (verbatim).**

| Tool            | Annotations | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui_guide`      | Readonly    | Read before changing Dynamic's own interface, only when the user asks to change, add or remove something in this app. Returns the mod API, slots, override points, stable selectors, the live mods with their health, and the rules. Call before `ui_mod_apply`.                                                                                                                                                                                                                               |
| `ui_mod_apply`  | Destructive | Create or update a mod: TSX, CSS and behavior loaded live into Dynamic's running interface, only when the user asks to change this app. The same `id` updates it. Returns compile diagnostics with code frames, or shows the change live as unsaved for the user to keep or remove and reports whether it mounted on the user's screen, with runtime errors mapped to your source lines. Never edit repo files to change this app's interface. Live full-access or default caller thread only. |
| `ui_mod_remove` | Destructive | Remove a mod from Dynamic's live interface. A change the user has not kept disappears; a kept mod becomes an unsaved removal the user can discard. History keeps every revision.                                                                                                                                                                                                                                                                                                               |
| `ui_mod_status` | Readonly    | Read a mod's health on connected clients, its recent errors mapped to source lines, its revisions, and with `includeSource` its files. Use after `ui_mod_apply` reports errors or when the user says a mod looks wrong.                                                                                                                                                                                                                                                                        |
| `ui_inspect`    | Readonly    | Outline what a connected Dynamic window shows: elements, stable data attributes, text, sizes, and problems such as clipped, zero-size or low-contrast elements. Scope it to a mod or a CSS selector to check a mod's result.                                                                                                                                                                                                                                                                   |
| `ui_view`       | Destructive | Manage Dynamic views, saved sets of mods the user switches between: `list`, `save` the unsaved changes into the active view or a new named one, `switch`, `rename`, `delete`, or `discard` the unsaved changes. The built-in Original view is the stock interface and cannot change. Only when the user asks.                                                                                                                                                                                  |
| `ui_history`    | Destructive | List recent changes to Dynamic's mods and views, undo or redo them, or restore a mod to an earlier revision as an unsaved change. Only when the user asks.                                                                                                                                                                                                                                                                                                                                     |

**Parameters** (`.annotate({ description })` on each field):

```ts
ui_guide:      { topic?: "overview" | "api" | "slots" | "overrides" | "anchors" | "examples" | "internals" | "mods"; // default overview
                 query?: string }                     // internals: path or export name search
ui_mod_apply:  { id: ModId; name?: string;            // name required on create
                 description?: string;
                 contributes?: Contribution[];         // required on create; omitted keeps the previous list
                 files?: Record<string, string>;       // full files, e.g. {"mod.tsx": "…", "mod.css": "…"}
                 edits?: { file: string; find: string; replace: string }[]; // applied to the head revision
                 baseRevision?: number;                // conflict check
                 wait?: boolean }                      // default true: wait up to 4 s for the client report
ui_mod_remove: { id: ModId }
ui_mod_status: { id?: ModId; revision?: number; includeSource?: boolean }
ui_inspect:    { modId?: ModId; selector?: string; clientId?: string; maxNodes?: number } // default 120, cap 200
ui_view:       { action: "list" | "save" | "switch" | "rename" | "delete" | "discard";
                 viewId?: string; name?: string; draft?: "save" | "discard" }
ui_history:    { action: "list" | "undo" | "redo" | "restore"; steps?: number; id?: ModId; revision?: number }
```

**`ui_mod_apply` result:**

```ts
{ ok: boolean; id: string; revision: number; unchanged?: true; state: "pending-add" | "pending-update";
  compile: { diagnostics: Diagnostic[]; warnings: Diagnostic[]; capabilities: Capability[]; contributions: string[] };
  mount: { status: "mounted" | "partial" | "errors" | "no_client" | "timeout";
           client?: { clientId: string; surface: "desktop" | "web"; route: string; visible: boolean };
           contributions: { key: string; mounted: boolean; reason?: "not-on-screen" | "selector-no-match" | "error"; rect?: Rect }[];
           errors: RuntimeError[]; css?: { rules: number; unmatchedSelectors: string[] }; unstyledClasses: string[] };
  next: string }   // one line, e.g. "chat.header.trailing only renders on a thread page; the user is on /settings/general."
Diagnostic   = { severity: "error" | "warning"; code: string; file: string; line: number; column: number; message: string; frame?: string; hint?: string }
RuntimeError = { phase: "load" | "link" | "setup" | "render" | "event" | "async" | "css"; message: string; file?: string; line?: number;
                 sourceLine?: string; componentStack?: string; count: number; hint?: string }
```

**How `ui_mod_apply` behaves:**

- **Waiting.** The server waits for a `Mounted` or `Errors` report for `(id, revision)` from the target client: the most recently focused visible one, else any connected one. After the first report it keeps listening for 750 ms to catch effect and async errors. The total wait is capped at 4 s. With no client connected it returns `no_client` at once.
- **Runtime hints.** Production React minifies its messages, so a small table decodes the common ones:
  - `Invalid hook call` (the mod brought its own React)
  - `Objects are not valid as a React child`
  - `getSnapshot should be cached`
  - `Maximum update depth`
  - `Rendered more hooks`
- **Edits.** A failed `find` returns the 3 nearest lines.

**Wiring:**

- `layerUiToolkit = toolkitRegistration(UiToolkit, UiHandlers.layer)` beside `layerThemeToolkit` (`McpHttpServer.ts:1595`), added to `layerTools` (`:1669`).
- Display verbs in `packages/shared/src/t3McpToolPresentation.ts` beside the theme rows (`:443-444`). Its test enforces them.
- `mcp__t3-code__ui_guide`, `ui_mod_status` and `ui_inspect` go in `CLAUDE_READ_ONLY_T3_MCP_ALLOWED_TOOLS` (`apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts:3111`).
- Routing line in `packages/provider-core/src/server/orchestrationInstructions.ts`, after `:25`: "- Changing, adding or removing anything in this app's own interface (panels, buttons, layout, behavior): `ui_guide`, then `ui_mod_apply`. Never edit repo files for it. Colors and fonts only: `t3_theme_set`." Also add `ui_*` to the deferred-tools sentence at `:65`.
- Bump `apps/server/src/provider/agentContextBudget.json` (`mcpToolListJsonBytes` is 64168 today) after measuring with `AgentContextBudget.test.ts`.
- **Guide content** lives in `packages/shared/src/dynamic/guide.ts`. The default `overview` stays at or under 6 KB:
  - Rules: one mod per visible change, and reuse the id to iterate.
  - Prefer, in order: slot, then override `before`/`after`/`props`, then anchor, then `wrap`/`replace`.
  - Use `@dynamic/ui` and theme tokens, put custom styles in `mod.css`, and prefix class names with the mod id.
  - Never loop an animation. Write text in the user's language. After errors, read `ui_mod_status` and fix with `edits`.
  - Then the slot and override catalogs, the stable selectors, and the live mods with their status.
  - `examples` returns 3 examples tested in CI (a sidebar footer card, a right-panel dashboard, a CSS plus props override).

## 8. Live push and WS methods

Contract file: `packages/contracts/src/dynamicUi.ts`, with one export line in `index.ts`. Add the methods to `WS_METHODS` and the Rpc definitions in `packages/contracts/src/rpc.ts`, using the `subscribeTerminalMetadata` template (`:781,:2488`).

| Method                                        | Kind   | Scope (`apps/server/src/auth/RpcAuthorization.ts`)               | Payload                                                                                                                                                                           |
| --------------------------------------------- | ------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `subscribeDynamicUi`                          | stream | `AuthOrchestrationReadScope`                                     | in `{clientId, surface, visible}` · out `{type:"index", index} \| {type:"probe", probe} \| {type:"storage", modId, key, value}`                                                   |
| `dynamicUiCommand`                            | unary  | `AuthSettingsWriteScope`, guarded in `CLIENT_GUARDED_RPC_SCOPES` | tagged union, listed below                                                                                                                                                        |
| `dynamicUiGetBundle`                          | unary  | read                                                             | `{hash}` → `{files: Record<path, code>, css: string \| null}`                                                                                                                     |
| `dynamicUiGetSource`                          | unary  | read                                                             | `{modId, revision}` → `{manifest, files}`                                                                                                                                         |
| `dynamicUiReport`                             | unary  | read, rate-limited per client                                    | `Presence{visible, focusedAt, route}` · `Mounted{modId, revision, contributions[], css, unstyledClasses[]}` · `Errors{modId, revision, errors[]}` · `ProbeReply{probeId, result}` |
| `dynamicUiStorageGet` / `dynamicUiStorageSet` | unary  | read / `AuthSettingsWriteScope`                                  | `{modId}` / `{modId, key, value}` (64 KB per mod, last write wins)                                                                                                                |

`dynamicUiCommand` variants:

- Mods: `Keep`, `Unkeep`, `Remove`, `RevertPending`, `SetDisabled`, `DeleteMod`, `RestoreRevision`, `Unquarantine`
- Views and draft: `DiscardDraft`, `SaveView`, `SwitchView`, `RenameView`, `DuplicateView`, `DeleteView`
- History: `Undo`, `Redo`
- Settings: `SetModsEnabled`, `SetAgentsMayChangeUi`, `SetPolicy`
- Packages: `ImportPackage`, `ExportPackage`

**Index** (the only thing pushed, at most 256 KB, sent whole on every change):

```ts
{ seq, modsEnabled, agentsMayChangeUi, activeViewId,
  views: { id, name, builtIn?, modCount, themeId?, updatedAt }[],
  live: { id, name, revision, bundleHash, contributes, capabilities, state: "pending-add" | "pending-update" | "kept",
          status: "ok" | "errored" | "quarantined", origin }[],
  draft: { op, modId, name, revision?, at }[],
  library: { id, name, headRevision, status, disabled, inViews: string[], origin }[],
  policies }
```

Wiring checklist:

- `ws.ts` handler table (`:4353` area)
- `RpcAuthorization.ts`
- `observability/RpcInstrumentation.ts`
- the `packages/client-runtime/src/rpc/client.ts:79` subscription tag union
- `clientRpcPermissions.ts:21`
- one entry in `apps/web/test/fakeEnvironment.ts`

The client subscribes only for `localEnvironmentIdAtom` (`apps/web/src/state/primaryEnvironment.ts:38`, the same gate as the theme at `state/server.ts:178-181`), from `startDynamicUi()`. Commands use `createEnvironmentRpcCommand` (the `state/agentSessions.ts` pattern), and controls are gated with `permissionAtom`. Mobile never subscribes, so it is not affected. Run `vp run report:wire` to confirm there is no change on existing streams.

## 9. Safety net

1. **`ModBoundary`** (`apps/web/src/dynamic/runtime/ModBoundary.tsx`): a class component with `getDerivedStateFromError` and `componentDidCatch`, which reports the error with its `componentStack`. It supports `resetKeys` for Retry.
   - Overrides fall back to `Base`.
   - Other contributions show a glass chip: "Pulse failed · Retry · Remove · Ask agent to fix".
   - One more boundary around `<DynamicHost/>` keeps engine errors from spreading.
2. **Errors outside React.** `window` `error` and `unhandledrejection` handlers attribute an error to a mod when `event.filename` or any stack frame starts with `dynamic-mod://<id>/<rev>/` (verified, §1). The line is the TSX line.
3. **Quarantine** (§7.1). Load, link and setup failures mark only that mod; the other mods keep loading.
4. **Crash loop.**
   - Before mods activate, write `localStorage["dynamic:boot"] = {at, mods, healthy: false}`. Mark it healthy after 10 s with no fatal error.
   - Two unhealthy boots in a row start the session in safe mode, with a banner listing the paused mods (Retry all, or Remove one).
   - Desktop: in the `render-process-gone` handler (`apps/desktop/src/window/DesktopWindow.ts:1091`), a second crash within 60 s reloads with the safe-mode parameter.
   - Desktop: a new `webContents.on("unresponsive")` handler shows the dialog "A mod may be stuck. Reload with mods off?" This covers infinite loops, which no boundary can catch.
5. **Safe mode** is per session and changes nothing on the server. In safe mode: no bundle fetch, no blob import, no mod CSS; slots and overrides render stock. A banner says "Mods are off for this session" with a "Turn back on" button.
   - Ways in:
     1. URL `?dynamic-safe-mode=1`, read in `startAppServices` (`appInit.tsx:265`) before the router starts, stored in sessionStorage, then stripped from the URL. Works in remote browsers too.
     2. Desktop `--safe-mode` or `DYNAMIC_SAFE_MODE=1`, which appends the parameter to `applicationUrl` (`DesktopWindow.ts:477`).
     3. Help menu: "Restart with Mods Off".
     4. Palette: "Turn off mods for this session".
     5. Settings, Dynamic, Safety.
     6. Panic key ⌘⌥⇧. (Ctrl+Alt+Shift+. elsewhere), registered in the capture phase on `window` before any mod loads. It unloads every mod without a reload.
     7. Crash-loop auto, and the unresponsive dialog.
   - **Server kill switch:** `modsEnabled: false`.
6. **Permissions** (Settings, Dynamic, Permissions): Allow / Ask / Block per capability, with per-mod overrides. The host functions check them at call time, and that check is authoritative. The compiler's capability list is what gets shown to the user.

| Capability                                             | Gates                                         | Default, agent-made (local)                                                                                  | Default, imported                                 |
| ------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `threads.read`, `projects.read`, `navigate`, `storage` | data hooks, navigation actions, `useModState` | Allow                                                                                                        | Allow                                             |
| `thread.send`, `thread.create`, `thread.manage`        | `sendMessage`, `newThread`                    | Ask: `requestConfirmDialog` with "Always allow for this mod", user activation required, 5 per minute per mod | Ask                                               |
| `network`                                              | unstripped CSS `url()`; flagged `fetch`       | Allow (flagged in the manager)                                                                               | Ask before first load                             |
| `internal`                                             | `@dynamic/app/*`, `desktopBridge`             | Allow, labeled "Full app access"                                                                             | Ask before first load, after a code review screen |

7. **Be honest in the UI:** "Mods run inside Dynamic with full access. These settings prevent accidents; they are not a sandbox."
8. **Manager immunity.** Settings, Mods and the Views page render inside `<DynamicSuppress>`, where slots, overrides and anchors render stock. Mod CSS is the one remaining exposure there; safe mode and the panic key cover it.
9. **Only local mods** (§8). Remote and secondary environments never run code in this client.

## 10. UX components and transitions

### 10.1 On-item chrome

The primitive is `components/ui/dynamic-item-chrome.tsx`, so it owns its look under `shadcn/no-restyle`. A glass pill appears at the item's top-right on hover or focus-within; it is always shown on touch (`pointer-coarse`). It reuses the reveal pattern at `HtmlRenderFrame.tsx:103` (pure CSS, no re-render on hover). Buttons are `Button variant="glass" size="icon-xs"`.

| Item state     | Controls                          | Extra                                                                                                      |
| -------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| pending add    | ★ Keep, ✕ Remove                  | Shown for the first 6 s; thin agent-accent edge (`--dynamic-agent-accent`, falls back to `var(--primary)`) |
| pending update | ★ Keep update, ↩ Revert           | Edge                                                                                                       |
| kept           | filled ★ (click to un-keep), ✕, ⋯ | ⋯ = View code, History, Disable, Ask agent to change                                                       |
| errored        | error chip                        | Retry, Remove, Ask agent to fix                                                                            |

- Overrides and anchors get their pill from the fixed chrome layer in `<DynamicHost/>`, placed with `getBoundingClientRect` and updated by a `ResizeObserver`.
- Contributions with no box (CSS, effects, `props` overrides, commands) appear as chips in the bar's Review list. Hovering a CSS chip outlines the elements its selectors match.
- **No Sparkles icon** (the `no-sparkles-icon` lint rule bans it).
- **"Ask agent to fix" and "Ask agent to change"** send to `origin.threadId` through `startThreadTurn`, with the mod id, the last 3 errors and the source lines involved. With no origin thread, they open a new draft thread instead.

### 10.2 Pending bar

- A glass pill: **"3 live changes · Review · Discard · Save as view"**.
- On chat routes it sits in `composer.above`; on other pages it is bottom-center in `app.overlay`.
- Review opens a popover with one row per op (name, kind chip, ✕, ★, Undo).
- Save as view, when the active view is a user view: primary "Save to <View>", secondary "Save as new view…" (a name dialog with a suggested name).
- The sidebar Views nav item shows a dot and the count.
- After ✕, a toast: "Pulse removed · Undo" for 8 s.

### 10.3 Transitions (`apps/web/src/dynamic/motion/`)

All motion uses WAAPI `element.animate()` with keyframes built in JS. View-transition CSS lives in an engine-owned adopted sheet, so `index.css` is not touched. The keyframes come from `emerge.html`.

| Motion                                                           | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Emerge** (slot, panel, page-nav and anchor items applied live) | **Origin:** center of `[data-chat-composer-form]` (`ChatComposer.tsx:4501`) if it is on screen, else the bottom-center of the viewport.<br>**Keyframes:** 0% `opacity 0, translate(dx,dy) scale(.06), radius 50%, blur(10px)` · 25% `opacity 1, translate(.6dx,.6dy) scale(.22,.28), radius 48% 52% 45% 55%, blur(4px)` · 55% `translate(0,-6px) scale(1.04,.96), blur(0)` · 75% `translate(0,2px) scale(.985,1.015)` · 100% none.<br>**Timing:** 1000 ms, `cubic-bezier(.2,.9,.25,1.08)`. Blur keys only if the item is at most 120 000 px².<br>**Glass:** while `data-dynamic-emerging` is set, `backdrop-filter` is off; it turns on when the item settles.<br>**Sheen:** one pass, a 700 ms `translateX` band in the chrome layer, starting at 60%.<br>**Chrome pill:** pops in at the end, 350 ms, `cubic-bezier(.3,1.6,.5,1)`. |
| **Melt** (remove)                                                | The reverse, 450 ms ease-in, toward the composer (or 24 px down). The registry holds the record as `leaving` until `finished`, then unmounts it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Restyle wave** (CSS, override swap, revert)                    | Await `waitForDraftHeroTransition()` (`components/chat/draftHeroTransition.ts:19`). If `document.startViewTransition` exists, run `startViewTransition(swap)` with a `mask-image` sweep on `::view-transition-new(root)` and a highlight band, 700 ms. Otherwise run the band overlay alone and swap at its midpoint.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Scene change** (switch view, discard all, undo of several ops) | Leaving items melt with a 40 ms stagger. Then CSS and overrides swap in one wave. Then entering items emerge with a 60 ms stagger in reading order. At most 6 items animate; the rest fade in 150 ms. The whole change is capped at 1.4 s.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Rules:

- Animate only transform, opacity, filter and clip-path.
- `will-change` only while running.
- Nothing loops (AGENTS.md).
- Cancel when the document is hidden.
- Animate only changes made after boot, never mods restored at boot.
- **Reduced motion** (`usePanelAnimationSettings` off, `prefers-reduced-motion`, or the Dynamic Motion setting off): a 150 ms opacity fade, no wave.
- Mods get all of this through `ModItem`, or can call `motion.*` / `<Emerge>` themselves.

## 11. Views page and settings pages

**Views library**, route `/views` (`routes/_chat.views.tsx`, a sidebar utility page: add `views` to the `isSidebarUtilityPage` regex at `mainAppLocation.ts:19`).

- **Entry points:** a sidebar item in `SidebarUtilityMenu` placed by the `sidebar.nav` slot, which is always visible (not added to `OPTIONAL_NAVIGATION_ENTRIES`, because mobile shares that list); the palette ("Open views", and "Switch view…" with one item per view).
- **Cards** show the preview image or an SVG schematic drawn from `contributes`, plus the name, mod count, theme swatch and an Active badge.
- **Actions:** Apply, Rename, Duplicate, Export, Delete.
- **Original** comes first and is labeled "Original · stock layout". It has only Apply and Duplicate.
- A dashed **"Describe a view"** card opens a new draft thread with a prefilled prompt. An **Import** button accepts `dynamic-view.json` or `dynamic-mod.json`. Imports show a code review screen when they need `internal` or `network`.
- **Naming.** T3's `SavedViewsMenu.tsx` (pull request and issue filter presets) stays as it is. Its labels are already scoped as "Saved pull request views" / "Saved issue views". Ours says "Views". The code always uses `DynamicView`, never `SavedView*`. Strings carry gt context `"dynamic ui views"`.

**Settings**: a new nav group "Dynamic", after Preferences in `ALL_SETTINGS_NAV_GROUPS` (`components/settings/settingsSearch.ts:144`). Register the paths in `SettingsPath` (`:20`), `SETTINGS_SECTION_LABELS` (`:103`) and `SETTINGS_SECTION_ICONS` (`SettingsSidebarNav.tsx:98`).

- **`/settings/mods`** (Mods):
  - The list shows name, a status pill (Live, Kept, Pending, Errored, Quarantined, Disabled), the views it is in, and the origin thread link.
  - Each mod has a detail page with: read-only Code (`<pre>` per file), History (revisions with Restore), Errors (last 20, mapped), the mod's own `settings` contribution, Export, Disable, and Delete (with confirm; undoable through history).
- **`/settings/dynamic`** (Dynamic):
  - Safety: safe-mode toggle for this session, server kill switch, "Allow agents to change the interface", panic key hint.
  - Permissions (§9.6).
  - Motion: on, reduced, or off.
  - Brand and theme: link to Appearance, and the theme used per view.

## 12. Repo rules

- **i18n:** all engine copy goes through gt-react `T` / `useGT` / `msg`. WP-E runs `vp run i18n:generate` and `vp run i18n:check` last and owns the translation JSON. Mod copy is user content: not translated and not linted.
- **Lint:** no em dashes in copy; no `title=` tooltips (use `SharedTooltipTrigger`); no raw colors or arbitrary values outside `components/ui/**`; no `useMemo`/`useCallback`; no Sparkles icon.
  - Subscriptions start in `startDynamicUi()` in `appInit.tsx`, beside `startEnvironmentThemeRepaint()` (`:288`), not in effects. Any remaining effect carries `t3code/no-unreasoned-state-sync -- <why>`.
- **React Compiler:** `apps/web/src/dynamic/**` must pass `reactCompilerCoverage.test.ts`. No try/catch/finally in render (use `runtime/props.ts` helpers). Classes (`ModBoundary`) are skipped by the compiler, which is fine.
- **Performance:**
  - `store.ts` (slot and override atoms), `DynamicSlot` and `overridable` are the only engine code in the main chunk. Everything else is in `import("./dynamic/runtime")`, loaded when the live set is non-empty or a Dynamic page opens.
  - The observer exists only while anchors exist.
  - Only the index is pushed; bundles are fetched by content hash.
  - Measure `vp run report:client` (chunks from the globs and lucide), `vp run report:wire` and `AgentContextBudget.test.ts`.
- **Surfaces walk:**
  - Entry points: chat (slots, bar), Settings, palette, panic key.
  - Clients: web and desktop. Mobile: not supported by design, and never subscribes.
  - Providers: every provider sees `ui_*` through `t3-code`. Deferring clients find them through `tool_search`. Claude read-only gets the 3 read tools.
  - Reverse states: ✕/★/un-keep, Revert, Discard, Undo/Redo, Disable/Enable, Quarantine/Retry, safe mode in and out.
  - Connection modes: local and remote browser served by this server load mods; secondary environments never do.
  - Docs: add one internals page later (the blob CSP decision, line-preserving errors, the local-only gate, no-remount override shape).

## 13. Tests (keep bar per `docs/internals/15_testing.md`)

- **contracts:** schema round-trips for the package, index, commands and reports.
- **server:**
  - `DynamicUi.test.ts`: the draft, keep, view and undo state machine; quarantine; GC; a persistence round trip; `baseRevision` conflicts.
  - `DynamicModCompiler.test.ts`: allowlist, did-you-mean, export and slot checks, code frames, line preservation, caps, idempotent hash.
  - Toolkit handler tests; `t3McpToolPresentation.test.ts`; `advertisedJsonSchema` entries; a budget bump.
- **web unit:** loader and `require` table; `safeMapProps`; error attribution from a `dynamic-mod://` stack; safe-mode precedence.
- **web browser** (`await using screen = await render(...)`):
  - `DynamicSlot.browser.test.tsx`: boundary fallback; override falls back to `Base`; `before`/`after`/`props` keep `Base` mounted (input focus survives); a failed update keeps the old revision; removal reverts every kind (registry invariants).
  - Item chrome ✕/★; the pending bar; reduced-motion path.
  - `examples.browser.test.tsx` mounts every guide example compiled by the real compiler.
- **catalog drift:** `catalog.test.ts` (slots and override ids present in the source).
- **desktop:** the CSP assertion (`ElectronProtocol.test.ts:295`).
- **Scenario** (`vp run scenarios:prove`): apply, mounted, ★, switch view to Original and back, ✕, Undo.
- **Evals:**
  - Routing cases in `evals/mcp-tool-use/`: "add a panel showing running threads" leads to `ui_guide` then `ui_mod_apply` with no file edits. "Make it dark blue" leads to `t3_theme_set`. Control: "add a sidebar to my React app" in a user repo edits files and does not use `ui_*`.
  - New `evals/dynamic-ui-authoring/`: first-apply success rate, and self-repair within 2 `edits` using only `ui_guide` and `ui_mod_status`, graded with the real compiler and the browser mount harness.

## 14. Work packages

Rule: **each file has exactly one owner.** New components are written by their owner and placed in upstream files by WP-D. Merge order is top to bottom; packages in the same row run in parallel.

| Order | Package                                                                            | Depends on             |
| ----- | ---------------------------------------------------------------------------------- | ---------------------- |
| Day 0 | WP-A commit 1 (contracts + catalog + stubs), WP-F CSP                              | isolation edits landed |
| 1     | WP-A core, WP-C, WP-E (motion and UI on a fake index)                              | WP-A commit 1          |
| 2     | WP-B (needs WP-A service, WP-C manifest), WP-D (needs WP-C components, WP-E pages) | 1                      |
| 3     | WP-F packaged check, Scenario, evals                                               | 2                      |

### WP-A: Contracts and server core

**Owns (new):**

- `packages/contracts/src/dynamicUi.ts`
- `packages/shared/src/dynamic/catalog.ts` (`DYNAMIC_SLOTS`, `DYNAMIC_OVERRIDES` with allowed modes, `DYNAMIC_ANCHOR_HOOKS`, each with descriptions)
- `apps/server/src/dynamic/**`: `DynamicUi.ts`, `DynamicUiStore.ts`, `DynamicModCompiler.ts`, `ProbeBroker.ts`, `history.ts`, and tests

**Owns (edits):**

- `packages/contracts/src/{index.ts, rpc.ts, clientRpcPermissions.ts}`
- `packages/client-runtime/src/rpc/client.ts`
- `packages/shared/package.json` (subpath exports for `dynamic/*`)
- `apps/server/package.json` (`sucrase`, `es-module-lexer`) and `pnpm-lock.yaml`
- `apps/server/src/{config.ts, server.ts, ws.ts}`, `auth/RpcAuthorization.ts`, `observability/RpcInstrumentation.ts`
- `apps/web/test/fakeEnvironment.ts`

**Commit 1 (day 0):** the contract, the catalog, and a stub `hostManifest.generated.ts` (empty names, `hash: "stub"`), so everyone can build.

**Provides:**

- `DynamicUiService` (methods in §7.1, Effect signatures, typed errors `DynamicUiError { code, message }`)
- `compileMod(input): Effect<CompileResult>`
- `awaitMount(id, revision, timeout): Effect<MountReport>`
- `probe(clientId?, request): Effect<ProbeResult>`
- The WS methods in §8

### WP-B: Agent surface

**Owns (new):**

- `apps/server/src/mcp/toolkits/ui/{tools.ts, handlers.ts}` and tests
- `packages/shared/src/dynamic/guide.ts` (guide text, rules, examples as strings)
- `evals/dynamic-ui-authoring/**`

**Owns (edits):**

- `apps/server/src/mcp/McpHttpServer.ts`
- `packages/shared/src/t3McpToolPresentation.ts` and its test
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts`
- `packages/provider-core/src/server/orchestrationInstructions.ts`
- `apps/server/src/provider/agentContextBudget.json`
- the `evals/mcp-tool-use` cases

**Also owns:** `apps/web/src/dynamic/examples.browser.test.tsx`. It uses WP-C's test harness `mountModForTest(pkg)`.

**Consumes:** the WP-A service, and `HOST_MANIFEST` and `HOST_TYPES` from WP-C.

**Provides:** the 7 tools in §7.2.

### WP-C: Web runtime and host API

**Owns (new):**

- `apps/web/src/dynamic/store.ts` (main-chunk atoms: `slotAtom(name)`, `overrideAtom(id)`, `liveIndexAtom`, `safeModeAtom`)
- `apps/web/src/dynamic/startDynamicUi.ts`
- `apps/web/src/dynamic/runtime/**`: loader, registry, `ModBoundary`, `ModItem`, props, effects, css, anchors, errors, probe/inspect, safeMode, boot sentinel, panic key, `mountModForTest`
- `apps/web/src/dynamic/host/**`: host implementation, module table, globs, permissions
- `apps/web/src/dynamic/slots/{DynamicSlot.tsx, overridable.tsx, DynamicHost.tsx, DynamicSuppress.tsx, DynamicPanelSurface.tsx, DynamicModPage.tsx, useDynamicPaletteItems.ts}`
- `apps/web/src/dynamic/commands.ts` (`createEnvironmentRpcCommand` wrappers)
- `packages/shared/src/dynamic/hostApi.ts`
- `scripts/dynamic-host-manifest.ts` and `packages/shared/src/dynamic/hostManifest.generated.ts`

**Owns (edits):**

- `apps/web/src/appInit.tsx` (one line)
- `apps/web/src/themeCss.ts` (export `sanitizeThemeCss`)
- `apps/web/src/threadPopoutStore.ts` (mirror the sheets)
- root `package.json` (the `dynamic:manifest` script)

**Provides:**

- The components above, with the props they will keep.
- The decoration API `registerItemDecorator({ wrap(item, children) })`. WP-E plugs in chrome and motion through it, so WP-C never imports UX.
- Item lifecycle events `entering | settled | leaving` with an `onLeft()` callback.
- Atoms: `draftSummaryAtom`, `modStatusAtom(id)`.

### WP-D: Web touchpoints and routes

**Owns every upstream web edit not owned by WP-C (each 1 to 10 lines):**

- `routes/__root.tsx`
- `components/Sidebar.tsx`
- `components/sidebar/{SidebarChrome.tsx, SidebarThreadRow.tsx, mainAppLocation.ts}`
- `components/chat/{ChatHeader.tsx, ChatComposer.tsx, ChatCanvas.tsx, MessagesTimeline.tsx}`
- `components/ChatView.tsx`
- `routes/_chat.index.tsx`
- `components/{WorkspacePageHeader.tsx, NoProjectsHero.tsx}`
- `components/RightPanelTabs.tsx`, `rightPanelStore.ts`, `closedViewStore.ts`, `reopenClosedView.ts`, `components/ReopenClosedViewShortcut.tsx`, `lib/copyThreadReference.ts`
- `components/CommandPalette.tsx`
- `components/settings/{settingsSearch.ts, SettingsSidebarNav.tsx}`

**Owns (new):**

- Thin route files `routes/_chat.views.tsx`, `routes/_chat.m.$modId.$.tsx`, `routes/_chat.settings.mods.tsx`, `routes/_chat.settings.dynamic.tsx`, and the regenerated `routeTree.gen.ts`
- `apps/web/src/dynamic/catalog.test.ts`

**Consumes:** WP-C components; the WP-E page components `ViewsPage`, `ModsSettingsPage`, `DynamicSettingsPage` and `ViewsNavItem`, stubbed until WP-E lands.

### WP-E: UX, motion and pages

**Owns (new):**

- `apps/web/src/dynamic/motion/**` (emerge, melt, wave, scene, budgets, reduced motion)
- `apps/web/src/dynamic/ux/**`: item chrome decorator, PendingBar, ReviewPopover, SaveViewDialog, SwitchViewDialog, ModErrorChip, SafeModeBanner, ViewsPage, ViewsNavItem, ModsSettingsPage, ModDetail, CodeViewer, DynamicSettingsPage, ImportReview
- `apps/web/src/components/ui/dynamic-*.tsx` primitives
- `apps/web/src/i18n/translations/*` (runs generation last)

**Consumes:** WP-C atoms, commands and the decorator API; the WP-A index shape.

**Provides:** the page components and `ViewsNavItem` named above.

### WP-F: Desktop and packaging

**Owns (edits):**

- `apps/desktop/src/electron/ElectronProtocol.ts` and `ElectronProtocol.test.ts` (`blob:`)
- `apps/desktop/src/window/DesktopWindow.ts` (safe-mode parameter at `:477`, `unresponsive` dialog, second crash leads to safe mode at `:1091`)
- `apps/desktop/src/app/DesktopConfig.ts` (`--safe-mode`, `DYNAMIC_SAFE_MODE`)
- `apps/desktop/src/window/DesktopApplicationMenu.ts` (Help: "Restart with Mods Off")

**Delivers:**

- The packaged check: build Dynamic.app per the build runbook, launch it with a temporary home, run Appendix A's probe page through the real `t3code://`/`dynamic://` handler, then apply one mod end to end.
- **v1.1:** `ui_screenshot`, a desktop `captureAppWindow` IPC (`webContents.capturePage`) that touches `ipc/*`, `preload.ts` and `packages/contracts/src/ipc.ts`. Not in v1, because those files carry uncommitted isolation edits.

**Provides:** the URL parameter `dynamic-safe-mode=1` (the contract with WP-C's `safeMode.ts`).

## 15. Open risks

1. **Mods run with full app privileges**, including `window.desktopBridge` IPC and the authenticated WebSocket. This is the owner's decision. The mitigations are local-only loading, pending-first visibility, consent policies, review screens for imports, undo and safe mode. A community marketplace needs signing and review before launch, and possibly an isolated runtime for untrusted packages.
2. **Packaged path not yet run.** The blob, CSP and sourceURL behavior was proven in unpackaged Electron 44.10.1 with identical scheme privileges. The sucrase bundling is inferred from the entry's requires and the `alwaysBundle` rule. WP-F proves both on a real Dynamic.app.
3. **Bundle shape.** The `@dynamic/app` glob turns off tree-shaking of the exports it covers, and may add chunks. The lucide chunk size is **UNVERIFIED**. Measure with `vp run report:client`. Fallback: narrow the glob to `components/`, `state/`, `hooks/`.
4. **Hot paths.** `sidebar.threadRow` and `thread.row.trailing` run per row, and the body `MutationObserver` runs while text streams. Measure before shipping them enabled.
5. **Tailwind classes in mods** have no CSS unless the app already uses them. v1 reports `unstyledClasses` and tells the agent to use `mod.css`. v1.1 option: server-side Tailwind JIT with `tailwindcss` `compile().build(candidates)` (4.3.3 is in the tree; **UNVERIFIED**).
6. **Anchors in React-owned DOM.** `before` and `after` placements insert foreign nodes beside React's. React tolerates this when it inserts and removes its own nodes, but an edge case can misplace a mount until the next observer pass.
7. **Upstream drift.** Internals and anchor selectors can break when T3 syncs. The catalog test fails loudly for the ids we own. Load errors flow to quarantine and back to the agent.
8. **View transitions** must not clobber the draft-hero transition; the engine waits for it. Browsers without support fall back to the band overlay.
9. **Module records leak** until reload, one per loaded revision. Bounded; Settings can offer "Reload to free memory" after 100 revisions in one session.
10. **Agent context budget.** Seven tools and one instruction line. Keep the descriptions tight and the long text in `ui_guide` results.
11. **Merge conflicts** with the uncommitted isolation work in `ElectronProtocol.ts`, `packages/contracts/src/ipc.ts` and `packages/shared/package.json`. Land that first.
12. **StrictMode** double-invokes effects in dev. Every registration must be idempotent by `(modId, revision, key)`.

## Appendix A: blob module spike (rerun for WP-F)

Run from a scratch folder with its own `userData`; it never touches `~/.t3`. Command: `env -u T3CODE_HOME apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron <dir>`. The main process registers a scheme with `{standard, secure, supportFetchAPI, corsEnabled, stream, codeCache}` and serves a page under two CSPs: today's `script-src`, and the same plus `blob:`. The page then:

```js
const blobUrl = (code) => URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
const url = blobUrl(
  'export default function(require,exports,module,setTimeout){const r=require("react");exports.v=r.useState();\n' +
    'exports.boom=function(){\n  throw new Error("boom");\n};\nexports.later=function(){setTimeout(function(){throw new Error("async")},0)};\n}\n' +
    "//# sourceURL=dynamic-mod://pulse/7/index.tsx",
);
const ns = await import(url); // blocked without blob: in script-src
const exp = {};
ns.default((s) => host[s], exp, { exports: exp }, setTimeout);
try {
  exp.boom();
} catch (e) {
  e.stack;
} // "at exports.boom (dynamic-mod://pulse/7/index.tsx:3:9)"
exp.later(); // window "error": filename dynamic-mod://pulse/7/index.tsx, lineno 5
```

Result on 2026-12-11 (Electron 44.10.1, Chrome 152.0.7977.169):

- Today's CSP: "Failed to fetch dynamically imported module", with a console CSP violation.
- With `blob:`: loads; `v === 42`; frames named by `sourceURL` with TSX line numbers; the adopted sheet applied (`rgb(1, 2, 3)`).
