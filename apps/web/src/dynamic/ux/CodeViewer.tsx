import { useGT } from "gt-react";
import { useState } from "react";

import { ScrollArea } from "../../components/ui/scroll-area";
import { cn } from "../../lib/utils";
import { numberedLines } from "./logic";

/**
 * A mod's source, read-only: one tab per file and a line-numbered `<pre>`. Mods are plain text the
 * user should be able to read before trusting them, so nothing here runs or highlights the code.
 */
export function CodeViewer({
  files,
  order,
  highlight,
  className,
}: {
  readonly files: Readonly<Record<string, string>>;
  readonly order: ReadonlyArray<string>;
  /** A line to mark, e.g. where an error was thrown. */
  readonly highlight?: { readonly file: string; readonly line: number } | null;
  readonly className?: string;
}) {
  const gt = useGT();
  const [chosen, setChosen] = useState<string | null>(null);
  const path =
    chosen !== null && order.includes(chosen)
      ? chosen
      : highlight && order.includes(highlight.file)
        ? highlight.file
        : (order[0] ?? null);
  if (path === null) {
    return <p className="text-sm text-muted-foreground">{gt`This revision has no files.`}</p>;
  }
  const lines = numberedLines(files[path] ?? "");
  const markedLine = highlight?.file === path ? highlight.line : null;
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {order.length > 1 ? (
        <div role="tablist" aria-label={gt`Files`} className="flex flex-wrap gap-1">
          {order.map((file) => (
            <button
              key={file}
              type="button"
              role="tab"
              aria-selected={file === path}
              onClick={() => setChosen(file)}
              className={cn(
                "rounded-md px-2 py-0.5 font-mono text-xs text-muted-foreground hover:text-foreground",
                file === path && "bg-accent text-foreground",
              )}
            >
              {file}
            </button>
          ))}
        </div>
      ) : (
        <div className="font-mono text-xs text-muted-foreground">{path}</div>
      )}
      <div className="overflow-hidden rounded-md bg-muted/50">
        <ScrollArea className="max-h-96">
          <pre
            role="tabpanel"
            aria-label={path}
            className="grid grid-cols-[auto_1fr] font-mono text-xs leading-5"
          >
            {lines.map(({ line, text }) => (
              <code
                key={line}
                data-line={line}
                data-marked={line === markedLine ? "" : undefined}
                className="contents [&[data-marked]>*]:bg-destructive/10"
              >
                <span className="select-none px-3 text-right text-muted-foreground/70 tabular-nums">
                  {line}
                </span>
                <span className="whitespace-pre pe-3">{text.length > 0 ? text : " "}</span>
              </code>
            ))}
          </pre>
        </ScrollArea>
      </div>
    </div>
  );
}
