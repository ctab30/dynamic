import { describe, expect, it } from "vite-plus/test";

import { resolveDynamicSpecifier } from "./catalog.ts";

describe("resolveDynamicSpecifier", () => {
  it("gates app internals behind the internal capability and rejects everything else", () => {
    expect(resolveDynamicSpecifier("@dynamic/app/state/entities")).toEqual({
      kind: "app",
      capability: "internal",
      subpath: "state/entities",
    });
    expect(resolveDynamicSpecifier("@dynamic/ui/button")).toEqual({
      kind: "ui",
      capability: null,
      subpath: "button",
    });
    expect(resolveDynamicSpecifier("react/jsx-runtime")?.kind).toBe("react");
    expect(resolveDynamicSpecifier("./lib/util")?.kind).toBe("relative");

    for (const specifier of [
      "lodash",
      "react-dom/client",
      "@dynamic/app/../../server/secrets",
      "@dynamic/app/",
      "@dynamic/ui/.hidden",
      "@dynamic/hostile",
      "constructor",
      "node:fs",
    ]) {
      expect(resolveDynamicSpecifier(specifier)).toBeNull();
    }
  });
});
