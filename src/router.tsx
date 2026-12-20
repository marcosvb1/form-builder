import {
  createRouter,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/client/components/AppShell";
import { ErrorState, PageSkeleton } from "@/client/components/blocks";
import { errorMessage } from "@/client/forms/shared";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    // Fluidez (design system): a page starts loading when the pointer rests
    // on its link; if it still takes more than half a second, its shape shows
    // as a skeleton (for at least 300ms, so it doesn't flash).
    defaultPreload: "intent",
    defaultPendingMs: 500,
    defaultPendingMinMs: 300,
    defaultPendingComponent: RoutePending,
    defaultErrorComponent: RouteError,
  });
}

function RoutePending() {
  return (
    <AppShell>
      <PageSkeleton />
    </AppShell>
  );
}

function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  return (
    <AppShell>
      <ErrorState
        icon={<TriangleAlert aria-hidden />}
        description={errorMessage(error)}
        retrying={retrying}
        onRetry={() => {
          setRetrying(true);
          void router.invalidate().finally(() => setRetrying(false));
        }}
      />
    </AppShell>
  );
}
