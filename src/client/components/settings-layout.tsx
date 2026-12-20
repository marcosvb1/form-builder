// Base dos apps (design-system/base). Não edite no app.
//
// A página de Configurações: abas em cima (linha embaixo da aba ativa),
// cada seção numa página própria, e o título "Configurações / Seção" no topo.
// No celular as abas rolam para o lado.
//
// Ordem das seções: "<Espaço> e membros" primeiro, depois uma por
// integração, e "Avançado" por último (fuso, retenção, limites).
import { cn } from "cn";
import type { ReactNode } from "react";

/** As abas de seções em cima e o conteúdo da seção ativa. */
export function SettingsLayout({
  label = "Seções de configurações",
  nav,
  children,
}: {
  /** Nome acessível da navegação. */
  label?: string;
  nav: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 pb-16 md:px-6">
        <nav
          aria-label={label}
          className="-mx-4 flex gap-4 overflow-x-auto [scrollbar-width:none] border-b border-border px-4 pt-3 md:mx-0 md:gap-5 md:px-0 md:pt-4"
        >
          {nav}
        </nav>
        <div className="space-y-6 pt-5 md:pt-6">{children}</div>
      </div>
    </div>
  );
}

/**
 * Uma aba de seção. `badge` mostra uma contagem (Produtos 12) e `dot` a
 * bolinha verde de "integração ligada".
 */
export function SettingsNavItem({
  icon,
  label,
  isActive,
  badge,
  dot,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  isActive: boolean;
  badge?: number;
  dot?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-status={isActive ? "active" : undefined}
      aria-current={isActive ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/60 data-[status=active]:font-medium data-[status=active]:text-foreground [&_svg]:size-4 [&_svg]:shrink-0",
        "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-foreground after:opacity-0 after:transition-opacity data-[status=active]:after:opacity-100",
      )}
    >
      {icon}
      <span>{label}</span>
      {typeof badge === "number" && badge > 0 ? (
        <span className="shrink-0 rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-xs leading-none font-medium text-muted-foreground tabular-nums">
          {badge}
        </span>
      ) : null}
      {dot ? (
        <span
          className="inline-block size-1.5 shrink-0 rounded-full bg-success"
          aria-label="Ativo"
        />
      ) : null}
    </button>
  );
}

/** O título do topo: "Configurações / Seção". */
export function SettingsTitle({
  section,
  root = "Configurações",
}: {
  section: string;
  root?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-sm">
      <span className="truncate font-medium text-foreground">{root}</span>
      <span className="text-muted-foreground/60" aria-hidden>
        /
      </span>
      <span className="truncate text-muted-foreground">{section}</span>
    </div>
  );
}
