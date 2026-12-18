import {
  createFileRoute,
  Link,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/client/components/AppShell";
import { StatusBadge } from "@/client/forms/shared";
import { cn } from "cn";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { getForm } from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/$formId")({
  loader: ({ params }) =>
    /^[0-9a-f-]{36}$/.test(params.formId)
      ? getForm({ data: { formId: params.formId } })
      : null,
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.title ?? "Form not found" }],
  }),
  component: FormLayout,
});

function FormLayout() {
  const form = Route.useLoaderData();
  const { formId } = Route.useParams();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Build and settings are editors: 720px (design system). Results is wide.
  const wide = pathname.endsWith("/results");
  if (!form)
    return (
      <AppShell>
        <EmptyState
          kind="error"
          title="Form not found"
          description="It may have been deleted, or it isn't yours."
          action={<Button render={<Link to="/" />}>Back to forms</Button>}
        />
      </AppShell>
    );
  return (
    <AppShell>
      <header className="-mt-1 space-y-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Forms
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {form.title}
          </h1>
          <StatusBadge status={form.status} />
        </div>
        <nav className="flex gap-6 border-b border-border" aria-label="Form">
          <Link
            to="/forms/$formId"
            params={{ formId }}
            className={tab(pathname === `/forms/${formId}`)}
          >
            Build
          </Link>
          <Link
            to="/forms/$formId/settings"
            params={{ formId }}
            className={tab(pathname === `/forms/${formId}/settings`)}
          >
            Share & settings
          </Link>
          <Link
            to="/forms/$formId/results"
            params={{ formId }}
            search={{ sort: undefined, dir: undefined, page: undefined }}
            className={tab(wide)}
          >
            Results
          </Link>
        </nav>
      </header>
      <div className={cn("space-y-6", !wide && "max-w-narrow")}>
        <Outlet />
      </div>
    </AppShell>
  );
}

/** One of the form's pages, as an underlined tab above its content. */
function tab(active: boolean) {
  return cn(
    "-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors",
    active
      ? "border-primary text-foreground"
      : "border-transparent text-muted-foreground hover:text-foreground",
  );
}
