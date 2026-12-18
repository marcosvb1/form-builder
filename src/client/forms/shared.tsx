import { Badge } from "@/client/components/ui/badge";

export type FormStatus = "draft" | "open" | "closed";

export function StatusBadge({ status }: { status: FormStatus }) {
  const variant = status === "open" ? "success" : status === "closed" ? "secondary" : "outline";
  const label = status === "open" ? "Open" : status === "closed" ? "Closed" : "Draft";
  return (
    <Badge variant={variant} data-testid="form-status">
      {label}
    </Badge>
  );
}

export function errorMessage(cause: unknown): string {
  if (cause instanceof Error) {
    try {
      const issues = JSON.parse(cause.message) as { message?: string }[];
      if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
    } catch {
      // not a validation error
    }
    return cause.message;
  }
  return "That didn't work. Try again.";
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
