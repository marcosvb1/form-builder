import type { ReactNode } from "react";
import { cn } from "cn";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Label } from "@/client/components/ui/label";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Spinner } from "@/client/components/ui/spinner";

/**
 * Componentes padrão do design system: os blocos de tela que se repetem em
 * todo app, montados com as peças de `ui/`. Vêm de
 * github.com/marcosvb1/design-system (sync.sh); não edite dentro do app.
 */

/** O card branco padrão: raio 12, borda, sem sombra. Use `p-5` por dentro. */
export const panelClass = "rounded-xl border border-border bg-card";

export function Panel({
  className,
  padded = true,
  ...props
}: React.ComponentProps<"div"> & {
  /** false para listas e tabelas, que encostam na borda. */
  padded?: boolean;
}) {
  return (
    <div className={cn(panelClass, padded && "p-5", className)} {...props} />
  );
}

/** Uma seção da página: título 16, descrição e ações à direita, 12 até o conteúdo. */
export function Section({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{title}</h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Um campo de formulário: rótulo, controle, e ajuda ou erro embaixo. */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  /** Com erro, ele aparece no lugar da ajuda. */
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Busca, selects e período acima de uma lista. Os controles aqui têm 32 de altura. */
export function FilterBar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  );
}

/** Um número em destaque: rótulo, valor e uma variação opcional. */
export function StatCard({
  label,
  value,
  detail,
  trend,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  /** A linha pequena embaixo, como "+8,2% na semana" ou "de 71". */
  detail?: ReactNode;
  /** up pinta o detalhe de verde, down de vermelho. */
  trend?: "up" | "down";
  className?: string;
}) {
  return (
    <div className={cn(panelClass, "p-5", className)}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </div>
      {detail ? (
        <div
          className={cn(
            "mt-0.5 text-xs tabular-nums",
            trend === "up"
              ? "text-success"
              : trend === "down"
                ? "text-destructive"
                : "text-muted-foreground",
          )}
        >
          {detail}
        </div>
      ) : null}
    </div>
  );
}

/** O estado vazio de uma lista ou página: ícone, título, texto e uma ação. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        panelClass,
        "flex flex-col items-center gap-2 px-5 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-1 grid size-10 place-items-center rounded-lg bg-foreground/5 text-muted-foreground [&_svg]:size-4">
          {icon}
        </div>
      ) : null}
      {title ? <div className="text-base font-semibold">{title}</div> : null}
      {description ? (
        <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_VARIANT = {
  success: "success",
  warning: "warning",
  danger: "destructive",
  info: "info",
  neutral: "secondary",
} as const;

const TONE_DOT = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
  neutral: "bg-muted-foreground",
} as const;

/** Um status com a cor do seu significado, igual em todos os apps. */
export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge variant={TONE_VARIANT[tone]} className={cn("gap-1.5", className)}>
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", TONE_DOT[tone])}
      />
      {children}
    </Badge>
  );
}

/** A confirmação antes de uma ação sem volta: "Apagar isto?". */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = "Apagar",
  cancelLabel = "Cancelar",
  destructive = true,
  pending = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Algo entre o texto e os botões, como uma caixa de seleção. */
  children?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            pending={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/*
 * Estados de carregando e de erro. Regra: na primeira carga, mostre a forma
 * do que vem (skeleton); ao atualizar, mantenha o dado e use `Refreshing`;
 * numa ação, use `pending` no botão. Spinner sozinho só onde não dá para
 * prever a forma (`LoadingState`).
 */

/** Linhas de lista ou tabela carregando, dentro de um `Panel padded={false}`. */
export function ListSkeleton({
  rows = 6,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn("divide-y divide-border", className)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-3 px-5">
          <Skeleton className="h-4" style={{ width: `${32 - (i % 3) * 6}%` }} />
          <Skeleton className="h-4 w-1/5 max-sm:hidden" />
          <Skeleton className="ml-auto h-4 w-12" />
        </div>
      ))}
    </div>
  );
}

/** Os cards de número carregando, no mesmo tamanho do `StatCard`. */
export function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <Panel className={className} aria-hidden>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-2 h-8 w-24" />
    </Panel>
  );
}

/** Um formulário carregando: rótulo e campo de 40, `fields` vezes. */
export function FormSkeleton({
  fields = 4,
  className,
}: {
  fields?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={cn("space-y-4", className)}
    >
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * A página inteira carregando: título, filtros e uma lista. É o
 * `defaultPendingComponent` do router, dentro da moldura do app.
 * `variant="form"` para telas de formulário.
 */
export function PageSkeleton({
  variant = "list",
  stats = 0,
}: {
  variant?: "list" | "form";
  /** Quantos cards de número acima da lista. */
  stats?: number;
}) {
  return (
    <div className="ds-fade space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-8 w-28" />
      </div>
      {stats > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: stats }, (_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : null}
      {variant === "form" ? (
        <Panel className="max-w-narrow">
          <FormSkeleton />
        </Panel>
      ) : (
        <>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-8 w-28" />
          </div>
          <Panel padded={false}>
            <ListSkeleton />
          </Panel>
        </>
      )}
    </div>
  );
}

/** Spinner centralizado com texto, para quando não dá para prever a forma. */
export function LoadingState({
  label = "Carregando...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "ds-fade flex min-h-40 flex-col items-center justify-center gap-3 text-small text-muted-foreground",
        className,
      )}
    >
      <Spinner className="size-5" aria-hidden />
      {label}
    </div>
  );
}

/**
 * Envolve um conteúdo que está sendo atualizado: o dado antigo fica na tela,
 * esmaecido (depois de 150ms), em vez de virar skeleton.
 */
export function Refreshing({
  active,
  className,
  children,
}: {
  active: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-busy={active} aria-busy={active || undefined}>
      <div className={cn("ds-busy-target", className)}>{children}</div>
    </div>
  );
}

/** Erro ao carregar: o que houve, em uma frase, e "Tentar de novo". */
export function ErrorState({
  title = "Não foi possível carregar",
  description = "Algo deu errado do nosso lado. Tente de novo em instantes.",
  onRetry,
  retrying,
  icon,
  className,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        panelClass,
        "ds-enter flex flex-col items-center gap-1 px-5 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive [&_svg]:size-5">
          {icon}
        </div>
      ) : null}
      <p className="text-heading">{title}</p>
      <p className="max-w-md text-body text-muted-foreground">{description}</p>
      {onRetry ? (
        <Button
          variant="outline"
          className="mt-4"
          pending={retrying}
          onClick={onRetry}
        >
          Tentar de novo
        </Button>
      ) : null}
    </div>
  );
}
