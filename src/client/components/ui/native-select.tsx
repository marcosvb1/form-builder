import { ChevronDown } from "lucide-react";
import type * as React from "react";
import { cn } from "cn";

interface NativeSelectProps
  extends Omit<React.ComponentProps<"select">, "size"> {
  selectSize?: "default" | "sm";
  wrapperClassName?: string;
}

function NativeSelect({
  className,
  wrapperClassName,
  selectSize = "default",
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div
      data-slot="native-select-wrapper"
      className={cn(
        "relative inline-flex w-full items-center",
        wrapperClassName,
      )}
    >
      <select
        data-slot="native-select"
        className={cn(
          "w-full min-w-0 appearance-none rounded-lg border border-input bg-card dark:bg-input/30 pr-8 pl-3 text-foreground shadow-2xs transition-colors outline-none hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60",
          selectSize === "sm" ? "h-8 text-xs" : "h-9 text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
}

export { NativeSelect };
