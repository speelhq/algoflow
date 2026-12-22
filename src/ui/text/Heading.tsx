// The one heading of the application's sections and groups (`docs/design/README.md`, Headings and
// lines).
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The heading of a section of the panel or of a group of a list: small, uppercase, widely tracked,
 * semibold, and muted (`docs/design/README.md`, Headings and lines). Where it stands gives its
 * spacing.
 */
export function Heading({
  className,
  children,
  ...props
}: ComponentProps<"h3"> & { children: ReactNode }) {
  return (
    <h3
      className={cn(
        "text-xs font-semibold tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  );
}
