import { CheckIcon, XIcon, type LucideProps } from "lucide-react";

type Props = Omit<LucideProps, "role" | "aria-label" | "aria-hidden"> & {
  mark: boolean;
  /** The name a screen reader reads, or `null` where a text beside the icon says it. */
  label: string | null;
};

/**
 * A mark or a verdict as an icon: ✓ for a passed case or a true condition, ✗ for a failed or a false
 * one (`pages.md`, Catalogs).
 */
export function MarkIcon({ mark, label, ...props }: Props) {
  const Icon = mark ? CheckIcon : XIcon;
  const name = label === null ? { "aria-hidden": true } : { role: "img", "aria-label": label };
  return <Icon {...props} {...name} data-mark={mark ? "yes" : "no"} />;
}
