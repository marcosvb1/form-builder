import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState, Panel } from "@/client/components/blocks";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { ResponseDialog, seconds } from "@/client/forms/ResponseDialog";
import { formatDate } from "@/client/forms/shared";
import { listSubmissions } from "@/serverFunctions/inbox";

export const Route = createFileRoute("/envios")({
  validateSearch: (search: Record<string, unknown>) => ({
    page: Number(search.page) > 1 ? Math.trunc(Number(search.page)) : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listSubmissions({ data: { page: deps.page ?? 1 } }),
  head: () => ({ meta: [{ title: "Envios" }] }),
  component: SubmissionsPage,
});

/** Every response to every form of mine, newest first. */
function SubmissionsPage() {
  const list = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [open, setOpen] = useState<{ formId: string; id: string } | null>(null);
  const page = search.page ?? 1;
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));

  return (
    <AppShell>
      <PageHeader title="Envios" description="As respostas de todos os seus formulários, das mais novas para as mais antigas." />
      {list.total === 0 ? (
        <EmptyState
          icon={<Inbox aria-hidden />}
          title="Nenhum envio ainda"
          description="Quando alguém responder um dos seus formulários, a resposta aparece aqui."
          action={<Button render={<Link to="/" />}>Ver formulários</Button>}
        />
      ) : (
        <div className="space-y-3">
          <Panel padded={false} className="overflow-hidden [&_tr]:border-border">
            <Table data-testid="submissions-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Enviado</TableHead>
                  <TableHead>Formulário</TableHead>
                  <TableHead className="hidden md:table-cell">Primeira resposta</TableHead>
                  <TableHead className="text-right">Pontos</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Tempo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="ds-stagger">
                {list.rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => setOpen({ formId: row.formId, id: row.id })}
                    data-testid="submission-row"
                  >
                    <TableCell className="whitespace-nowrap">
                      <button
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => setOpen({ formId: row.formId, id: row.id })}
                      >
                        {formatDate(row.submittedAt)}
                      </button>
                    </TableCell>
                    <TableCell className="max-w-56 truncate">
                      <Link
                        to="/forms/$formId/results"
                        params={{ formId: row.formId }}
                        search={{ sort: undefined, dir: undefined, page: undefined }}
                        className="hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {row.formTitle}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden max-w-72 truncate text-muted-foreground md:table-cell">
                      {row.preview || "–"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.score}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {seconds(row.durationMs)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Página {page} de {pages} · {list.total} {list.total === 1 ? "envio" : "envios"}
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Página anterior"
                disabled={page <= 1}
                onClick={() => navigate({ search: { page: page - 1 > 1 ? page - 1 : undefined } })}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Próxima página"
                disabled={page >= pages}
                onClick={() => navigate({ search: { page: page + 1 } })}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      )}
      {open ? (
        <ResponseDialog formId={open.formId} responseId={open.id} canDelete onClose={() => setOpen(null)} />
      ) : null}
    </AppShell>
  );
}
