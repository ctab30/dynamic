import { cn } from "~/lib/utils";

/**
 * The product name set as type: body size, weight 600, the system font, no tracking (doctrine
 * §3.5). It inherits its color, so callers choose label-1 or label-2.
 */
export function DynamicWordmark(props: { readonly className?: string }) {
  return (
    <span className={cn("font-sans text-sm leading-none font-semibold", props.className)}>
      {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product name */}
      Dynamic
    </span>
  );
}
