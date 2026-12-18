import { Link } from "@tanstack/react-router";
import { cn } from "cn";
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

/** The form's pages, in the AppShell bar. */
export function FormNav({ formId }: { formId: string }) {
  const tabs = [
    { to: "/forms/$formId", label: "Build" },
    { to: "/forms/$formId/settings", label: "Share & settings" },
    { to: "/forms/$formId/results", label: "Results" },
  ] as const;
  return (
    <nav className="flex min-w-0 items-center gap-1 overflow-x-auto text-sm">
      <Link to="/" className="shrink-0 px-2 py-1 text-muted-foreground hover:text-foreground">
        Forms
      </Link>
      <span className="text-muted-foreground">/</span>
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          params={{ formId }}
          activeOptions={{ exact: true }}
          className={cn("shrink-0 rounded-md px-2 py-1 text-muted-foreground hover:text-foreground")}
          activeProps={{ className: "bg-muted text-foreground" }}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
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
