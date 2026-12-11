import type { ComponentProps, ReactNode } from "react";

import { cn } from "../../lib/utils";

/**
 * A settings row with the same layout as `SettingsRow`, for Dynamic's own settings. Those live on
 * this machine's environment and in this session, so the scope, inheritance and reset machinery
 * of server settings does not apply.
 */
export function DynamicSettingsRow({
  title,
  description,
  control,
  children,
  className,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly control?: ReactNode;
}) {
  return (
    <div
      data-slot="settings-row"
      className={cn(
        "group/settings-row @container/settings-row rounded-xl px-3 sm:px-4",
        children ? "pt-3 pb-3" : "py-3",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-3 @lg/settings-row:flex-row @lg/settings-row:items-center @lg/settings-row:gap-8">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="min-h-5 min-w-0 text-sm font-medium text-foreground">{title}</h3>
          {description ? (
            <p className="max-w-2xl text-pretty text-xs leading-normal text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {control ? (
          <div className="flex w-full min-w-0 shrink-0 items-center gap-2 @lg/settings-row:w-auto @lg/settings-row:justify-end">
            {control}
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
