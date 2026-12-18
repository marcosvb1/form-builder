import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import { getForm } from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/$formId")({
  loader: ({ params }) =>
    /^[0-9a-f-]{36}$/.test(params.formId) ? getForm({ data: { formId: params.formId } }) : null,
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.title ?? "Form not found" }] }),
  component: FormLayout,
});

function FormLayout() {
  const form = Route.useLoaderData();
  const { formId } = Route.useParams();
  // Build and settings are editors: 720px (design system). Results is wide.
  const wide = useRouterState({ select: (s) => s.location.pathname.endsWith("/results") });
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
    <AppShell form={{ id: formId, title: form.title }} width={wide ? "full" : "narrow"}>
      <Outlet />
    </AppShell>
  );
}
