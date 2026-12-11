import { expect, it } from "@effect/vitest";
import {
  DYNAMIC_GUIDE_EXAMPLES,
  DYNAMIC_GUIDE_TOPICS,
  dynamicUiGuide,
} from "@t3tools/shared/dynamic/guide";
import * as Effect from "effect/Effect";

import { compileMod } from "../../../dynamic/DynamicModCompiler.ts";
import { advertisedJsonSchema } from "../../advertisedJsonSchema.ts";
import { UiToolkit } from "./tools.ts";

it("advertises contributes as one object per entry with its kind, for every provider", () => {
  const schema = advertisedJsonSchema(UiToolkit.tools.ui_mod_apply) as {
    properties: { contributes: { items: { properties: { kind: unknown }; required: unknown } } };
  };
  expect(schema.properties.contributes.items.properties.kind).toEqual({
    type: "string",
    enum: ["slot", "override", "anchor", "panel", "page", "command", "effect", "settings"],
  });
  expect(schema.properties.contributes.items.required).toEqual(["kind", "export"]);
  expect(JSON.stringify(schema)).not.toContain("anyOf");
});

it.effect("every guide example compiles with no errors or warnings", () =>
  Effect.gen(function* () {
    for (const example of DYNAMIC_GUIDE_EXAMPLES) {
      const compiled = yield* compileMod({
        manifest: {
          id: example.apply.id,
          name: example.apply.name,
          description: example.apply.description,
          contributes: example.apply.contributes,
          ...(example.apply.files["mod.css"] === undefined ? {} : { css: "mod.css" }),
        },
        files: example.apply.files,
        revision: 1,
      });
      expect({ id: example.apply.id, ok: compiled.ok, diagnostics: compiled.diagnostics }).toEqual({
        id: example.apply.id,
        ok: true,
        diagnostics: [],
      });
      expect(compiled.warnings, example.apply.id).toEqual([]);
    }
  }),
);

it("keeps the overview within 6 KB however many mods are live", () => {
  const live = Array.from({ length: 40 }, (_, index) => ({
    id: `mod-with-a-long-name-${index}`,
    name: `A mod with a fairly long display name ${index}`,
    revision: index + 1,
    state: "kept" as const,
    status: "ok" as const,
  }));
  const guide = dynamicUiGuide({ live });
  expect(new TextEncoder().encode(guide).length).toBeLessThanOrEqual(6 * 1024);
  expect(guide).toContain('- mod-with-a-long-name-0 "A mod with a fairly long display name 0" r1');
  expect(guide).toMatch(/- and \d+ more; ui_mod_status lists them/);
});

it("answers every topic, and searches internals by path or export name", () => {
  for (const topic of DYNAMIC_GUIDE_TOPICS) {
    expect(dynamicUiGuide({ topic }).length, topic).toBeGreaterThan(200);
  }
  expect(dynamicUiGuide({ topic: "internals", query: "primaryEnvironment" })).toContain(
    "@dynamic/app/state/primaryEnvironment: ",
  );
  expect(dynamicUiGuide({ topic: "internals", query: "zz-no-such-thing" })).toContain(
    'Nothing matches "zz-no-such-thing".',
  );
});
