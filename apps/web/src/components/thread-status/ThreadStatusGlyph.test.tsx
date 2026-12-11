import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import type { ThreadStatusKind } from "./resolveThreadStatus";
import { THREAD_STATUS_TONE_CLASS_NAME, ThreadStatusGlyph } from "./ThreadStatusGlyph";

const KINDS = Object.keys(THREAD_STATUS_TONE_CLASS_NAME) as ThreadStatusKind[];

/** The glyph as a grayscale viewer sees it: geometry only, every color and class stripped. */
function grayscaleShape(kind: ThreadStatusKind): string {
  return renderToStaticMarkup(<ThreadStatusGlyph kind={kind} />)
    .replace(/ class="[^"]*"/g, "")
    .replace(/ data-kind="[^"]*"/g, "");
}

describe("ThreadStatusGlyph", () => {
  it("draws every status that shows a mark in its own shape (R11)", () => {
    // A guest request shares the approval disc on purpose (D8): both wait for your OK.
    const marked = KINDS.filter((kind) => kind !== "idle" && kind !== "woke" && kind !== "request");
    const shapes = new Map<string, ThreadStatusKind>();
    for (const kind of marked) {
      const shape = grayscaleShape(kind);
      expect(shape).toContain("<svg");
      expect(shapes.get(shape), `${kind} draws the same shape as ${shapes.get(shape)}`).toBe(
        undefined,
      );
      shapes.set(shape, kind);
    }
    expect(shapes.size).toBe(marked.length);
  });

  it("keeps the slot when there is nothing to draw", () => {
    for (const kind of ["idle", "woke"] as const) {
      const markup = renderToStaticMarkup(<ThreadStatusGlyph kind={kind} label="Finished" />);
      expect(markup).not.toContain("<svg");
      expect(markup).toContain('aria-hidden="true"');
      expect(markup).toContain("size-4");
    }
  });

  it("names the glyph with its words", () => {
    const markup = renderToStaticMarkup(
      <ThreadStatusGlyph kind="approval" label="Waiting for your approval" />,
    );
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Waiting for your approval"');
  });

  it("animates only the Working arc, and stills it under Reduce Motion", () => {
    for (const kind of KINDS) {
      const markup = renderToStaticMarkup(<ThreadStatusGlyph kind={kind} />);
      expect(markup.includes("animate-spin")).toBe(kind === "working");
    }
    expect(renderToStaticMarkup(<ThreadStatusGlyph kind="working" />)).toContain(
      "motion-reduce:animate-none",
    );
  });

  it("uses the accent only for needs-you states and red only for a failure", () => {
    const accent = KINDS.filter((kind) =>
      THREAD_STATUS_TONE_CLASS_NAME[kind].includes("system-accent"),
    );
    expect(accent.toSorted()).toEqual(["approval", "input", "plan", "request"]);
    const alert = KINDS.filter((kind) =>
      THREAD_STATUS_TONE_CLASS_NAME[kind].includes("destructive"),
    );
    expect(alert).toEqual(["failed"]);
  });
});
