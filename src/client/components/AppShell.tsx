import { Link, useRouterState } from "@tanstack/react-router";
import { FileText, Inbox, Send } from "lucide-react";
import type { ReactNode } from "react";
import { AppFrame, NavGroup, NavItem } from "@/client/components/AppFrame";

/**
 * The frame every signed-in page sits in: the Gateway apps' standard sidebar
 * (AppFrame, from the design system) and the page beside it. A page starts
 * with a `PageHeader`. A form's own pages are tabs in its layout
 * (src/routes/forms.$formId.tsx). The public form page (/f/:slug) doesn't use it.
 */
export function AppShell({
  width,
  children,
}: {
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
        </>
      }
    >
      {children}
    </AppFrame>
  );
}
