import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";
import { ChevronDown, ChevronUp, Maximize2, X } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Button } from "@/client/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/client/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";

/**
 * Painel de detalhe do design system: um registro aberto ao lado da lista,
 * num painel largo (880) com cabeçalho, abas e "abrir em tela cheia". O mesmo
 * conteúdo vira página com `DetailView`, sem repetir código.
 * Vem de github.com/marcosvb1/design-system (sync.sh); não edite no app.
 *
 * Regras: Resumo é sempre a primeira aba e cabe sem rolar; cada aba mostra
 * uma coisa (não repita dados entre abas); ações do registro ficam no
 * cabeçalho, à direita; o que muda a lista (apagar) fecha o painel.
 */

export interface DetailTab {
  value: string;
  label: string;
  /** Uma contagem ao lado do nome ("Cliques 128"). */
  count?: number;
  content: ReactNode;
}

interface DetailHeaderProps {
  title: ReactNode;
  /** A linha embaixo do título (URL, e-mail, código). */
  description?: ReactNode;
  /** Selos ao lado do título (estado, campanha). */
  badges?: ReactNode;
  /** Ícone, avatar ou miniatura à esquerda do título. */
  media?: ReactNode;
  /** Ações do registro (Editar, Copiar, menu ⋯), à direita. */
  actions?: ReactNode;
}

interface DetailBodyProps extends DetailHeaderProps {
  tabs: DetailTab[];
  /** Aba aberta, se você controla (para guardar na URL). */
  tab?: string;
  onTabChange?: (tab: string) => void;
  /** Mostra o esqueleto no lugar do conteúdo enquanto carrega. */
  loading?: boolean;
  /** Rodapé fixo (Salvar/Cancelar de uma aba editável). */
  footer?: ReactNode;
}

/**
 * O painel lateral. Passe `fullPage` com o link da página do registro (por
 * exemplo `<Link to="/links/$id" params={{ id }} />`) para o botão de tela
 * cheia, e `onPrevious`/`onNext` para andar pela lista sem fechar (também
 * com as teclas K e J).
 */
export function DetailPanel({
  open,
  onOpenChange,
  fullPage,
  onPrevious,
  onNext,
  ...body
}: DetailBodyProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fullPage?: ReactElement;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  // J/K andam pela lista, como no Gmail e no Linear.
  useEffect(() => {
    if (!open || (!onNext && !onPrevious)) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable=true]"))
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" && onNext) onNext();
      if (e.key === "k" && onPrevious) onPrevious();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onNext, onPrevious]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        size="xl"
        showCloseButton={false}
        className="gap-0 p-0"
      >
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
          <div className="flex items-center gap-0.5">
            {onPrevious || onNext ? (
              <>
                <IconAction
                  label="Anterior (K)"
                  onClick={onPrevious}
                  disabled={!onPrevious}
                >
                  <ChevronUp />
                </IconAction>
                <IconAction
                  label="Próximo (J)"
                  onClick={onNext}
                  disabled={!onNext}
                >
                  <ChevronDown />
                </IconAction>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-0.5">
            {fullPage ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Abrir em tela cheia"
                      nativeButton={false}
                      render={fullPage}
                    />
                  }
                >
                  <Maximize2 />
                </TooltipTrigger>
                <TooltipContent>Abrir em tela cheia</TooltipContent>
              </Tooltip>
            ) : null}
            <IconAction
              label="Fechar (Esc)"
              onClick={() => onOpenChange(false)}
            >
              <X />
            </IconAction>
          </div>
        </div>
        <DetailBody {...body} inPanel />
      </SheetContent>
    </Sheet>
  );
}

/**
 * O mesmo cabeçalho e abas do painel, numa página (a "tela cheia"). Use
 * dentro do `AppShell`, no lugar do `PageHeader`.
 */
export function DetailView(props: DetailBodyProps & { back?: ReactNode }) {
  const { back, ...body } = props;
  return (
    <div className="space-y-0">
      {back ? <div className="mb-3">{back}</div> : null}
      <DetailBody {...body} />
    </div>
  );
}

function DetailBody({
  title,
  description,
  badges,
  media,
  actions,
  tabs,
  tab,
  onTabChange,
  loading,
  footer,
  inPanel = false,
}: DetailBodyProps & { inPanel?: boolean }) {
  const [inner, setInner] = useState(tabs[0]?.value ?? "");
  const current =
    tab ?? (tabs.some((t) => t.value === inner) ? inner : tabs[0]?.value);
  const Title = inPanel ? SheetTitle : "h1";
  const Desc = inPanel ? SheetDescription : "p";

  return (
    <TabsPrimitive.Root
      value={current}
      onValueChange={(v) => {
        const next = String(v);
        setInner(next);
        onTabChange?.(next);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className={cn("shrink-0", inPanel ? "px-6 pt-5" : "pt-1")}>
        <div className="flex items-start gap-3">
          {media ? <div className="shrink-0">{media}</div> : null}
          <div className="min-w-0 flex-1 space-y-1">
            {loading ? (
              <>
                <Skeleton className="h-7 w-64" />
                <Skeleton className="h-4 w-80" />
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Title className="truncate text-title font-semibold tracking-tight text-foreground">
                    {title}
                  </Title>
                  {badges}
                </div>
                {description ? (
                  <Desc className="truncate text-sm text-muted-foreground">
                    {description}
                  </Desc>
                ) : null}
              </>
            )}
          </div>
          {actions && !loading ? (
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          ) : null}
        </div>
        <TabsPrimitive.List
          className={cn(
            "mt-4 flex gap-5 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            inPanel && "-mx-6 px-6",
          )}
        >
          {tabs.map((t) => (
            <TabsPrimitive.Tab
              key={t.value}
              value={t.value}
              className={cn(
                "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/60 data-[active]:font-medium data-[active]:text-foreground",
                "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-foreground after:opacity-0 after:transition-opacity data-[active]:after:opacity-100",
              )}
            >
              {t.label}
              {typeof t.count === "number" ? (
                <span className="rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-xs leading-none font-medium text-muted-foreground tabular-nums">
                  {t.count}
                </span>
              ) : null}
            </TabsPrimitive.Tab>
          ))}
        </TabsPrimitive.List>
      </div>
      <div
        className={cn(
          "min-h-0 flex-1",
          inPanel && "overflow-y-auto px-6 pt-5 pb-8",
          !inPanel && "pt-6",
        )}
      >
        {loading ? (
          <DetailSkeleton />
        ) : (
          tabs.map((t) => (
            <TabsPrimitive.Panel
              key={t.value}
              value={t.value}
              className="ds-fade space-y-5 outline-none"
            >
              {t.content}
            </TabsPrimitive.Panel>
          ))
        )}
      </div>
      {footer ? (
        <div
          className={cn(
            "flex shrink-0 items-center justify-end gap-2 border-t border-border bg-background py-3",
            inPanel ? "px-6" : "mt-6",
          )}
        >
          {footer}
        </div>
      ) : null}
    </TabsPrimitive.Root>
  );
}

/**
 * Pares rótulo e valor, em duas colunas (Criado em / 8 dez 2026). Para a aba
 * Resumo. `columns={1}` empilha.
 */
export function DetailFields({
  items,
  columns = 2,
  className,
}: {
  items: { label: ReactNode; value: ReactNode; wide?: boolean }[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4",
        columns === 2 && "sm:grid-cols-2",
        columns === 3 && "sm:grid-cols-3",
        className,
      )}
    >
      {items.map((item, i) => (
        <div
          key={i}
          className={cn("min-w-0 space-y-1", item.wide && "sm:col-span-full")}
        >
          <dt className="text-xs font-medium text-muted-foreground">
            {item.label}
          </dt>
          <dd className="text-sm break-words">{item.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-56 rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}

function IconAction({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
