import type React from "react";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ErrorState, LoadingState } from "@/client/components/blocks";
import { Card, CardContent } from "@/client/components/ui/card";
import { Runner } from "@/client/respond/Runner";
import { ThemeScope } from "@/client/respond/Theme";
import { hiddenValues } from "@/lib/form";
import { getPublicForm } from "@/serverFunctions/respond";

export const Route = createFileRoute("/f/$slug/")({
  validateSearch: (search: Record<string, unknown>): Record<string, string> =>
    Object.fromEntries(
      Object.entries(search)
        .filter(([, v]) => typeof v === "string" || typeof v === "number")
        .map(([k, v]) => [k, String(v).slice(0, 500)]),
    ),
  loader: ({ params }) => getPublicForm({ data: { slug: params.slug } }),
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.open ? loaderData.title : "Form closed" }],
    // The organization's OpenAnalytics site counts the visit (link, referrer,
    // device, place); the Runner reports form_start and form_submit to it.
    scripts: loaderData?.open && loaderData.analytics ? [{ src: loaderData.analytics, defer: true }] : [],
  }),
  component: RespondPage,
  // Respondents aren't members: no app sidebar around the router's
  // default loading and error states (src/router.tsx).
  pendingComponent: () => (
    <PublicPage>
      <LoadingState />
    </PublicPage>
  ),
  errorComponent: PublicError,
});

function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-dvh overflow-y-auto">
      <main className="mx-auto w-full max-w-2xl px-4 py-10 md:py-16">{children}</main>
    </div>
  );
}

function PublicError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <PublicPage>
      <ErrorState
        description={error instanceof Error ? error.message : undefined}
        onRetry={() => void router.invalidate()}
      />
    </PublicPage>
  );
}

/** The page's address without its query; empty while rendering on the server. */
function pageUrl(): Record<string, string> {
  if (typeof window === "undefined") return {};
  return { url: `${window.location.origin}${window.location.pathname}`.slice(0, 500) };
}

/**
 * Reports a custom event to OpenAnalytics; the deferred script may still be
 * loading, so it waits for it a little.
 */
function trackEvent(name: string, props: Record<string, string | number>, tries = 20) {
  const api = (window as { openAnalytics?: { track: (n: string, p: object) => void } }).openAnalytics;
  if (api) api.track(name, props);
  else if (tries > 0) window.setTimeout(() => trackEvent(name, props, tries - 1), 500);
}

function RespondPage() {
  const form = Route.useLoaderData();
  const search = Route.useSearch();
  const { slug } = Route.useParams();
  return (
    <PublicPage>
      <ThemeScope theme={form.definition?.theme}>
        {form.open ? (
          <Runner
            definition={form.definition}
            slug={slug}
            onePerBrowser={form.onePerBrowser}
            hidden={hiddenValues(form.definition, { ...search, ...pageUrl() })}
            onEvent={form.analytics ? (name, props) => trackEvent(name, { form_id: form.id, ...props }) : undefined}
          />
        ) : (
          <Card>
            <CardContent className="py-6">
              <p className="text-lg font-medium" data-testid="closed-message">
                This form is closed.
              </p>
            </CardContent>
          </Card>
        )}
      </ThemeScope>
    </PublicPage>
  );
}
