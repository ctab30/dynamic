import { describe, expect, it } from "vite-plus/test";

import type { DynamicPropsEntry } from "../store";
import { safeMapProps } from "./props";

const entry = (
  key: string,
  map: DynamicPropsEntry["map"],
  errors: unknown[],
): DynamicPropsEntry => ({
  key,
  modId: key,
  revision: 1,
  order: 0,
  map,
  report: (error) => errors.push(error),
});

describe("safeMapProps", () => {
  it("chains mappers in order and skips one that throws or returns a non-object", () => {
    const errors: unknown[] = [];
    const chain = [
      entry("label", (props) => ({ ...props, label: "Message" }), errors),
      entry(
        "broken",
        () => {
          throw new Error("mapper failed");
        },
        errors,
      ),
      entry("nothing", () => undefined, errors),
      entry("size", (props) => ({ ...props, size: "lg" }), errors),
    ];
    expect(safeMapProps(chain, { label: "Field", size: "sm" })).toEqual({
      label: "Message",
      size: "lg",
    });
    expect(errors.map((error) => (error as Error).message)).toEqual([
      "mapper failed",
      "A props override must return the props object, got undefined.",
    ]);
  });
});
