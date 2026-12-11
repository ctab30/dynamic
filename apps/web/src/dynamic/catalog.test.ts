// oxlint-disable effecttsgo/node-builtin-import -- a plain test that reads the catalog's source files.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import {
  DYNAMIC_ANCHOR_HOOKS,
  DYNAMIC_OVERRIDES,
  DYNAMIC_SLOTS,
} from "@t3tools/shared/dynamic/catalog";
import { describe, expect, it } from "vite-plus/test";

const webSource = NodePath.resolve(import.meta.dirname, "..");
const read = (file: string) => NodeFS.readFileSync(NodePath.join(webSource, file), "utf8");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const allSource = NodeFS.readdirSync(webSource, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
  .map(read)
  .join("\n");

// Mods name these ids; an upstream sync that drops one would break them without a compile error.
describe("dynamic catalog", () => {
  it.each(DYNAMIC_SLOTS.map((slot) => [slot.id, slot.file] as const))(
    "slot %s is placed in %s",
    (id, file) => {
      expect(read(file)).toMatch(new RegExp(`<DynamicSlot\\s+name="${escape(id)}"`));
    },
  );

  it.each(
    DYNAMIC_OVERRIDES.map((override) => [override.id, override.component, override.file] as const),
  )("override %s wraps %s in %s", (id, component, file) => {
    expect(read(file)).toMatch(
      new RegExp(`overridable\\(\\s*"${escape(id)}",\\s*${component}(Base)?\\s*\\)`),
    );
  });

  it.each(DYNAMIC_ANCHOR_HOOKS.map((hook) => hook.selector))(
    "anchor hook %s is still in the web source",
    (selector) => {
      const attribute = /^\[(data-[a-z-]+)\]$/.exec(selector)?.[1];
      expect(attribute).toBeDefined();
      expect(allSource).toMatch(new RegExp(`["'\\s]${attribute}["'=\\s]`));
    },
  );
});
