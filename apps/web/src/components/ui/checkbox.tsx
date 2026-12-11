import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";

import { cn } from "~/lib/utils";

const rootClassName =
  "relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-sm border border-label-3 bg-background not-dark:bg-clip-padding outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 aria-invalid:border-destructive/60 data-disabled:opacity-64 data-checked:border-transparent sm:size-4 dark:not-data-checked:bg-fill-3 contrast-more:border-label-2";

const indicatorClassName =
  "-inset-px absolute flex items-center justify-center rounded-sm text-white data-unchecked:hidden data-checked:bg-system-accent data-indeterminate:text-foreground";

const variantClassNames = {
  default: "",
  contrast: "border-foreground/55",
};

type CheckboxVariant = keyof typeof variantClassNames;

function Checkbox({
  className,
  variant = "default",
  ...props
}: CheckboxPrimitive.Root.Props & { variant?: CheckboxVariant }) {
  return (
    <CheckboxPrimitive.Root
      className={cn(rootClassName, variantClassNames[variant], className)}
      data-slot="checkbox"
      {...props}
    >
      {/* Keep an inner gap in the focus outline. Explicit glyph colors resist row icon-muting rules. */}
      <CheckboxPrimitive.Indicator
        className={indicatorClassName}
        data-slot="checkbox-indicator"
        render={(props, state) => (
          <span {...props}>
            {state.indeterminate ? (
              <svg
                className="size-3.5 text-current sm:size-3"
                fill="none"
                height="24"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                viewBox="0 0 24 24"
                width="24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M5.252 12h13.496" />
              </svg>
            ) : (
              <svg
                className="size-3.5 text-current sm:size-3"
                fill="none"
                height="24"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                viewBox="0 0 24 24"
                width="24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
              </svg>
            )}
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

// Checkbox's look without its hidden input, for a row that is itself the button.
function CheckboxMark({
  checked,
  variant = "default",
}: {
  checked: boolean;
  variant?: CheckboxVariant;
}) {
  const state = checked ? { "data-checked": "" } : { "data-unchecked": "" };
  return (
    <span
      aria-hidden
      className={cn(rootClassName, variantClassNames[variant])}
      data-slot="checkbox"
      {...state}
    >
      <span className={indicatorClassName} data-slot="checkbox-indicator" {...state}>
        <svg
          className="size-3.5 text-current sm:size-3"
          fill="none"
          height="24"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          viewBox="0 0 24 24"
          width="24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
        </svg>
      </span>
    </span>
  );
}

export { Checkbox, CheckboxMark };
