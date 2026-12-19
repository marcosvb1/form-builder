/*
 * Kit de sidebar dos apps do Gateway Pontuei (padrão OpenSEO).
 * Arquivo copiado do kit canônico (sidebar-padrao/kit): não edite aqui,
 * mude o kit e rode o sync de novo.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import {
  ChevronLeft,
  ChevronsUpDown,
  LayoutGrid,
  PanelLeftIcon,
} from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { ThemePreferenceRadio } from "@/client/components/ThemePreferenceMenuItems";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/client/components/ui/sidebar";

/**
 * A moldura de todo app: a sidebar de 240px à esquerda (volta ao Gateway,
 * nome do app, seletor opcional, grupos de navegação, rodapé com
 * Configurações e o menu da conta, que tem o tema e a volta ao Every App,
 * como no OpenMail) e o painel da página ao lado. Ctrl/⌘+B esconde a
 * sidebar; abaixo de 768px ela vira gaveta e uma barra de 48px aparece no
 * topo. O documento não rola; o painel rola.
 *
 * Conteúdo (padrão OpenSEO): margem de 24px (16px no celular), alinhado à
 * esquerda. `width="full"` (padrão) ocupa toda a largura, para listas,
 * tabelas e painéis; `width="narrow"` limita a 720px, para formulários e
 * Configurações. `width="bare"` entrega o painel sem margem (editores,
 * telas de duas colunas).
 */
export function AppFrame({
  appName,
  switcher,
  nav,
  footer,
  width = "full",
  bar,
  barActions,
  insetClassName,
  children,
}: {
  /** Nome do app, em negrito no topo da sidebar e na barra do celular. */
  appName: string;
  /** Seletor de contexto (workspace, empresa, projeto), se o app tiver. */
  switcher?: ReactNode;
  /** Os grupos de navegação: `NavGroup` com `NavItem` dentro. */
  nav: ReactNode;
  /** Itens do rodapé, acima da conta: normalmente o `NavItem` de Configurações. */
  footer?: ReactNode;
  /** Largura do conteúdo: full (padrão), narrow (720px) ou bare (sem margem). */
  width?: "full" | "narrow" | "bare";
  /**
   * Barra opcional de 48px no topo do painel (título ou breadcrumb). No
   * celular dá lugar ao nome do app.
   */
  bar?: ReactNode;
  /** Ações à direita da barra (aparecem também no celular). */
  barActions?: ReactNode;
  /** Classes extras do painel (o Leitor tira o encaixe para o vidro do Optic). */
  insetClassName?: string;
  children: ReactNode;
}) {
  const { gatewayUrl, me } = useGateway();
  // Fluidez: enquanto a próxima página carrega, a atual fica na tela,
  // esmaecida, com uma barra fina no topo (as duas só depois de 150ms, para
  // não piscar em resposta rápida). A página nova entra com um fade curto.
  const loading = useRouterState({ select: (s) => s.isLoading });
  const pathname = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname,
  });
  return (
    <SidebarProvider className="h-dvh min-h-0 overflow-hidden">
      <Sidebar variant="inset" collapsible="offcanvas">
        <SidebarHeader className="gap-0 px-3 pt-2 pb-1">
          <div className="flex items-center justify-between gap-1">
            {gatewayUrl ? (
              <a
                href={gatewayUrl}
                className="inline-flex h-7 w-fit items-center gap-0.5 rounded-md pr-2 pl-0.5 text-sm text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground"
              >
                <ChevronLeft className="size-4" aria-hidden />
                <span>Every App</span>
              </a>
            ) : (
              <span />
            )}
            <CollapseButton className="hidden md:inline-flex" />
          </div>
          <Link
            to="/"
            className="block truncate px-1 pt-1 pb-2 text-base font-semibold tracking-tight text-sidebar-foreground"
          >
            {appName}
          </Link>
          {switcher ? <div className="min-w-0 pb-1">{switcher}</div> : null}
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="Navegação principal">{nav}</nav>
        </SidebarContent>
        <SidebarFooter className="gap-0 border-t border-sidebar-border pb-[max(--spacing(2),env(safe-area-inset-bottom))]">
          {footer ? <SidebarMenu>{footer}</SidebarMenu> : null}
          <AccountMenu gatewayUrl={gatewayUrl} me={me} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className={cn("min-h-0 overflow-hidden", insetClassName)}>
        <TopBar appName={appName} bar={bar} actions={barActions} />
        <div className="ds-progress" data-active={loading} aria-hidden />
        <div
          className="min-h-0 flex-1 overflow-y-auto"
          data-busy={loading}
          aria-busy={loading || undefined}
        >
          {width === "bare" ? (
            <div key={pathname} className="ds-busy-target ds-fade h-full">
              {children}
            </div>
          ) : (
            <main
              key={pathname}
              className={cn(
                "ds-busy-target ds-enter",
                CONTENT_CLASS,
                width === "narrow" ? "max-w-narrow" : "max-w-none",
              )}
            >
              {children}
            </main>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

type Me = { email: string; orgName: string | null; orgRole: string };

/** Do loader da rota raiz (src/serverFunctions/gateway.ts). */
function useGateway(): { gatewayUrl: string | null; me: Me | null } {
  const gatewayUrl = useRouterState({
    select: (state) => {
      const root = state.matches[0]?.loaderData as
        | { gatewayUrl?: string | null }
        | undefined;
      return root?.gatewayUrl ?? null;
    },
  });
  const me = useRouterState({
    select: (state) => {
      const root = state.matches[0]?.loaderData as { me?: Me } | undefined;
      return root?.me ?? null;
    },
    structuralSharing: true,
  });
  return { gatewayUrl, me };
}

const ROLE_LABEL: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
};

/**
 * O menu da conta no rodapé, como o do OpenMail: quem está logado, o tema e
 * a volta ao Every App. Não há "Sair": o Gateway entra e sai de todos os apps
 * de uma vez, pelas páginas dele.
 */
function AccountMenu({
  gatewayUrl,
  me,
}: {
  gatewayUrl: string | null;
  me: Me | null;
}) {
  const initial = (me?.email[0] ?? "?").toUpperCase();
  const avatar = (size: string) => (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground",
        size,
      )}
      aria-hidden
    >
      {initial}
    </span>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={me ? `Conta: ${me.email}` : "Conta"}
            className="mt-1 flex h-10 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm text-sidebar-foreground outline-none hover:bg-sidebar-accent/55 focus-visible:ring-2 focus-visible:ring-sidebar-ring data-popup-open:bg-sidebar-accent"
          />
        }
      >
        {avatar("size-7")}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {me?.email ?? "Conta"}
          </span>
          {me?.orgName ? (
            <span className="block truncate text-xs text-sidebar-foreground/60">
              {me.orgName}
            </span>
          ) : null}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-sidebar-foreground/50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            {avatar("size-9 text-sm")}
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">
                {me?.email ?? "—"}
              </span>
              {me ? (
                <span className="block text-xs">
                  {ROLE_LABEL[me.orgRole] ?? me.orgRole}
                  {me.orgName ? ` · ${me.orgName}` : ""}
                </span>
              ) : null}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <span className="text-sm">Tema</span>
          <ThemePreferenceRadio />
        </div>
        {gatewayUrl ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<a href={gatewayUrl} />}>
              <LayoutGrid />
              Voltar ao Every App
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A área da página: 24px de margem (16px no celular), alinhada à esquerda. */
const CONTENT_CLASS = "w-full space-y-6 px-4 pt-4 pb-16 md:px-6 md:pt-6";

/**
 * A barra de 48px do topo: sempre no celular; no computador, quando a
 * sidebar está escondida (é por ela que se reabre) ou a página tem `bar`.
 */
function TopBar({
  appName,
  bar,
  actions,
}: {
  appName: string;
  bar?: ReactNode;
  actions?: ReactNode;
}) {
  const { state, isMobile } = useSidebar();
  const showToggle = isMobile || state === "collapsed";
  if (!showToggle && !bar && !actions) return null;
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2 pt-[env(safe-area-inset-top)] md:px-6">
      {showToggle ? <CollapseButton className="md:-ml-4" /> : null}
      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        {bar && !isMobile ? (
          bar
        ) : (
          <Link
            to="/"
            className="truncate text-base font-semibold text-foreground"
          >
            {appName}
          </Link>
        )}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      ) : null}
    </div>
  );
}

function CollapseButton({ className }: { className?: string }) {
  const { toggleSidebar } = useSidebar();
  return (
    <button
      type="button"
      aria-label="Mostrar ou esconder o menu (Ctrl/⌘+B)"
      title="Mostrar ou esconder o menu (Ctrl/⌘+B)"
      onClick={toggleSidebar}
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
        className,
      )}
    >
      <PanelLeftIcon className="size-4" aria-hidden />
    </button>
  );
}

/** Um grupo de itens, com rótulo pequeno em caixa alta. */
export function NavGroup({
  label,
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <SidebarGroup className="py-1">
      {label ? (
        <SidebarGroupLabel className="h-7 tracking-wider uppercase">
          {label}
        </SidebarGroupLabel>
      ) : null}
      <SidebarGroupContent>
        <SidebarMenu>{children}</SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** A linha de navegação: discreta em repouso; a atual ganha fundo e a barra azul de 3px. */
const NAV_ITEM_CLASS =
  "relative text-sidebar-foreground/70 hover:bg-sidebar-accent/55 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground data-active:before:absolute data-active:before:inset-y-1 data-active:before:left-0 data-active:before:w-[3px] data-active:before:rounded-r-full data-active:before:bg-primary";

/**
 * Um item da sidebar. `render` é o elemento do link (`<Link to="..." />` ou
 * `<a href="..." />`); sem ele, vira botão com `onClick`. Fecha a gaveta no
 * celular ao clicar.
 */
export function NavItem({
  icon,
  label,
  active = false,
  badge,
  render,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  badge?: ReactNode;
  render?: ReactElement;
  onClick?: () => void;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={render}
        isActive={active}
        aria-current={active ? "page" : undefined}
        className={NAV_ITEM_CLASS}
        onClick={() => {
          onClick?.();
          setOpenMobile(false);
        }}
      >
        {icon}
        <span>{label}</span>
      </SidebarMenuButton>
      {badge !== undefined && badge !== null && badge !== 0 ? (
        <SidebarMenuBadge className="text-sidebar-foreground/50">
          {badge}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}
