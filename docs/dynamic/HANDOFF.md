# Dynamic: handoff (2026-12-11)

Branch `main` here = integrated build (Native restyle + live mod engine). Based on T3 Code tag v0.1.16-nightly.20261211.6068.

## Read first

- `docs/dynamic/ENGINE_SPEC.md`: mod engine spec and work packages.
- `docs/dynamic/design/DOCTRINE.md` + `native-mockup.html` + `frames/`: the chosen "Native" design.
- Owner decisions: Keep is a check mark, never a star. Views page is Dynamic's; rename T3's PR/issue "Saved views" to "Saved Filters". Mods have full app access (safety net: error boundaries, safe mode, undo). Marketplace later, so mods/views are portable packages.

## Done

- White-label plumbing: name Dynamic, home `~/.dynamic` (DYNAMIC_HOME), port base 4773, scheme `dynamic`, updater off, packaged app ignores inherited T3CODE_HOME.
- Engine: contracts, server service + compiler + history, web runtime, UX (item chrome, pending bar, Views page, settings pages, glass motion), 7 `ui_*` agent tools, slots wired into T3 screens, desktop safe mode.
- Native restyle: tokens, SF type, status glyphs, sidebar, header, composer, inspector, palette, menus; "Dynamic" branding.

## NOT done / unverified

1. **End-to-end test never finished** (agent applies a real mod in the packaged app, keep/save view/switch/remove/undo). Do this first.
2. Combined code review (correctness, security: mods only from local env, RPC auth, CSP `blob:` change) not run.
3. Thread details card (environment, Open in editor, Servers, Lineage) is hidden by default by the restyle; owner wants it **visible by default, restyled like a macOS widget**.
4. Critics scored the restyle 5/10 and 6/10 before polish; re-run the screenshot harness and critique again. Harness scripts lived outside the repo (scratchpad); rebuild from the plan in this doc if needed: seed fake threads, Playwright, 1440x900 light/dark.
5. App icon: mockup icon not yet exported to all macOS icon assets (needs Icon Composer export).
6. Passkeys / T3 Connect sign-in under the new scheme unverified (unsigned build).

## Build and run

```
export PATH="$HOME/.local/share/vite-plus/js_runtime/node/26.14.0/bin:$PATH"   # Node 26 required
vp i
env -u T3CODE_HOME -u T3CODE_PORT T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=1 \
  vp run dist:desktop:artifact --platform mac --target dir --arch arm64
# needs native/resource-monitor/target/aarch64-apple-darwin/release/t3-resource-monitor (no Rust here: copy from an installed T3 Code app)
env -i HOME=$HOME PATH=/usr/bin:/bin open -n release/mac-arm64/Dynamic.app
```

Known unrelated check failure: `vp run check:changed` "unused patches" (apps/docs peer dep drift upstream).
