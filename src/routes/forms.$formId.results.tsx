import { createFileRoute, getRouteApi, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/client/components/EmptyState";
import { Panel } from "@/client/components/blocks";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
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
import { getSummary, listResponses } from "@/serverFunctions/results";

type Sort = "submittedAt" | "score" | "durationMs";

export const Route = createFileRoute("/forms/$formId/results")({
  validateSearch: (search: Record<string, unknown>) => ({
    sort: (["submittedAt", "score", "durationMs"].includes(search.sort as string) ? search.sort : undefined) as
      | Sort
      | undefined,
    dir: search.dir === "asc" ? ("asc" as const) : undefined,
    page: Number(search.page) > 1 ? Math.trunc(Number(search.page)) : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const [summary, list] = await Promise.all([
      getSummary({ data: { formId: params.formId } }),
      listResponses({
        data: {
          formId: params.formId,
          sort: deps.sort ?? "submittedAt",
          dir: deps.dir ?? "desc",
          page: deps.page ?? 1,
        },
      }),
    ]);
    return { summary, list };
  },
  component: ResultsPage,
});

const parent = getRouteApi("/forms/$formId");

function ResultsPage() {
  const form = parent.useLoaderData()!;
  const { summary, list } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [openId, setOpenId] = useState<string | null>(null);
  const sort = search.sort ?? "submittedAt";
  const dir = search.dir ?? "desc";
  const page = search.page ?? 1;
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));

  const sortBy = (column: Sort) =>
    navigate({
      search: {
        sort: column === "submittedAt" ? undefined : column,
        dir: sort === column && dir === "desc" ? "asc" : undefined,
        page: undefined,
      },
    });

  const SortHead = ({ column, children, className }: { column: Sort; children: string; className?: string }) => (
    <TableHead className={className} aria-sort={sort === column ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <Button variant="ghost" size="xs" className="-ml-2" onClick={() => sortBy(column)}>
        {children}
        {sort === column ? dir === "asc" ? <ArrowUp /> : <ArrowDown /> : <ArrowUpDown className="opacity-50" />}
      </Button>
    </TableHead>
  );

  return (
    <>
      <div className="flex justify-end">
        <Button variant="outline" render={<a href={`/export/${form.id}`} download />} data-testid="download-csv">
          <Download /> Download CSV
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="metrics">
        <Metric
          label="Visitors (90 days)"
          value={summary.visits.status === "ok" ? String(summary.visits.visitors) : "–"}
          testId="metric-views"
        />
        <Metric
          label="Started"
          value={summary.visits.status === "ok" ? String(summary.visits.starts) : "–"}
          testId="metric-starts"
        />
        <Metric label="Submissions" value={String(summary.submissions)} testId="metric-submissions" />
        <Metric
          label="Completion rate"
          value={summary.completionRate === null ? "–" : `${Math.round(summary.completionRate * 100)}%`}
          testId="metric-completion"
        />
        <Metric
          label="Average time"
          value={summary.submissions ? seconds(summary.averageSeconds * 1000) : "–"}
          testId="metric-time"
        />
      </div>
      <VisitsNote visits={summary.visits} />

      {summary.submissions === 0 ? (
        <EmptyState title="No responses yet" description="Responses appear here once people submit the form." />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Summary</h2>
            <div className="space-y-3" data-testid="question-summaries">
              {summary.questions.map((q) => (
                <Card key={q.id} size="sm" data-testid="question-summary">
                  <CardHeader>
                    <CardTitle className="break-words">{q.title}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {q.answered} of {summary.submissions} answered
                    </p>
                  </CardHeader>
                  <CardContent>
                    {q.kind === "choices" ? (
                      <ul className="space-y-2">
                        {q.options.map((o) => {
                          const share = q.answered ? o.count / q.answered : 0;
                          return (
                            <li key={o.label} className="space-y-1 text-sm">
                              <div className="flex justify-between gap-2">
                                <span className="truncate">{o.label}</span>
                                <span className="tabular-nums text-muted-foreground">
                                  {o.count} · {Math.round(share * 100)}%
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${o.label}: ${o.count}`}>
                                <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                    {q.kind === "average" ? (
                      <p className="text-2xl font-semibold tabular-nums" data-testid="average">
                        {q.average === null ? "–" : q.average.toFixed(1)}
                        {q.outOf ? <span className="text-sm font-normal text-muted-foreground"> / {q.outOf}</span> : null}
                        <span className="ml-2 text-sm font-normal text-muted-foreground">average</span>
                      </p>
                    ) : null}
                    {q.kind === "text" ? (
                      q.latest.length ? (
                        <ul className="space-y-1 text-sm">
                          {q.latest.map((text, i) => (
                            <li key={i} className="rounded-md bg-muted px-3 py-2 break-words">
                              {text}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">No answers.</p>
                      )
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Responses</h2>
            <Panel padded={false} className="overflow-hidden [&_tr]:border-border">
              <Table data-testid="responses-table">
                <TableHeader>
                  <TableRow>
                    <SortHead column="submittedAt">Submitted</SortHead>
                    {list.firstQuestion ? <TableHead className="hidden sm:table-cell">{list.firstQuestion}</TableHead> : null}
                    <SortHead column="score" className="text-right">
                      Score
                    </SortHead>
                    <SortHead column="durationMs" className="hidden text-right sm:table-cell">
                      Time
                    </SortHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.rows.map((row) => (
                    <TableRow key={row.id} className="cursor-pointer" onClick={() => setOpenId(row.id)} data-testid="response-row">
                      <TableCell>
                        <button type="button" className="text-left hover:underline" onClick={() => setOpenId(row.id)}>
                          {formatDate(row.submittedAt)}
                        </button>
                      </TableCell>
                      {list.firstQuestion ? (
                        <TableCell className="hidden max-w-56 truncate sm:table-cell">{row.preview}</TableCell>
                      ) : null}
                      <TableCell className="text-right tabular-nums" data-testid="response-score">
                        {row.score}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{seconds(row.durationMs)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Panel>
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span data-testid="page-info">
                Page {page} of {pages} · {list.total} {list.total === 1 ? "response" : "responses"}
              </span>
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => navigate({ search: { ...search, page: page - 1 > 1 ? page - 1 : undefined } })}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Next page"
                  disabled={page >= pages}
                  onClick={() => navigate({ search: { ...search, page: page + 1 } })}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
          </section>
        </>
      )}

      {openId ? (
        <ResponseDialog formId={form.id} responseId={openId} canDelete={form.canEdit} onClose={() => setOpenId(null)} />
      ) : null}
    </>
  );
}

function Metric({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums" data-testid={testId}>
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

/** Where the visits came from, or why OpenAnalytics' numbers are missing. */
function VisitsNote({
  visits,
}: {
  visits:
    | { status: "ok"; sources: { key: string; value: number }[]; devices: { key: string; value: number }[]; reportUrl: string }
    | { status: "unavailable"; reason: string };
}) {
  if (visits.status !== "ok")
    return <p className="text-sm text-muted-foreground" data-testid="visits-unavailable">{visits.reason}</p>;
  const list = (rows: { key: string; value: number }[]) =>
    rows.length ? rows.map((r) => `${r.key} ${r.value}`).join(" · ") : "–";
  return (
    <p className="text-sm text-muted-foreground" data-testid="visits-breakdown">
      Visits measured by{" "}
      <a className="underline underline-offset-2" href={visits.reportUrl} target="_blank" rel="noreferrer">
        OpenAnalytics
      </a>
      . Sources: {list(visits.sources)}. Devices: {list(visits.devices)}.
    </p>
  );
}
