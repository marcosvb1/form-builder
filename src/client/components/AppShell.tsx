import { Link, useRouterState } from "@tanstack/react-router";
import { ChartColumn, FileText, Hammer, Inbox, Send, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { AppFrame, NavGroup, NavItem } from "@/client/components/AppFrame";

/**
 * The frame every signed-in page sits in: the Gateway apps' standard sidebar
 * (AppFrame, from the design system) and the page beside it. A page starts
 * with a `PageHeader`. Inside a form, the sidebar also lists that form's
 * pages. The public form page (/f/:slug) doesn't use it.
 */
export function AppShell({
  form,
  width,
  children,
}: {
  /** The open form, to list its pages in the sidebar. */
  form?: { id: string; title: string };
  /** Content width (see AppFrame): narrow for editors and settings. */
  width?: "full" | "narrow";
  children: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <AppFrame
      appName="Form Builder"
      width={width}
      nav={
        <>
          <NavGroup>
            <NavItem
              icon={<FileText />}
              label="Forms"
              active={pathname === "/"}
              render={<Link to="/" />}
            />
            <NavItem
              icon={<Inbox />}
              label="Envios"
              active={pathname === "/envios"}
              render={<Link to="/envios" search={{ page: undefined }} />}
            />
            <NavItem
              icon={<Send />}
              label="Destinos"
              active={pathname === "/destinos"}
              render={<Link to="/destinos" />}
            />
          </NavGroup>
          {form ? (
            <NavGroup label={form.title}>
              <NavItem
                icon={<Hammer />}
                label="Build"
                active={pathname === `/forms/${form.id}`}
                render={<Link to="/forms/$formId" params={{ formId: form.id }} />}
              />
              <NavItem
                icon={<Share2 />}
                label="Share & settings"
                active={pathname === `/forms/${form.id}/settings`}
                render={<Link to="/forms/$formId/settings" params={{ formId: form.id }} />}
              />
              <NavItem
                icon={<ChartColumn />}
                label="Results"
                active={pathname === `/forms/${form.id}/results`}
                render={<Link to="/forms/$formId/results" params={{ formId: form.id }} search={{ sort: undefined, dir: undefined, page: undefined }} />}
              />
            </NavGroup>
          ) : null}
        </>
      }
    >
      {children}
    </AppFrame>
  );
}
