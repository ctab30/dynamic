import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/lib/utils";

// Static tonal placeholders: no shimmer or breathing (doctrine §10, item 38).
const skeletonVariants = cva("bg-fill-2", {
  variants: {
    shape: {
      block: "rounded-sm",
      card: "rounded-lg",
      pill: "rounded-full",
    },
  },
  defaultVariants: { shape: "block" },
});

function Skeleton({
  className,
  shape,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof skeletonVariants>) {
  return (
    <div className={cn(skeletonVariants({ shape }), className)} data-slot="skeleton" {...props} />
  );
}

export { Skeleton };
