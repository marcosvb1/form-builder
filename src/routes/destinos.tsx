import { createFileRoute, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, Send, Settings2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState, Panel, StatusBadge } from "@/client/components/blocks";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { errorMessage, formatDate } from "@/client/forms/shared";
import { listDestinations, saveAnalytics } from "@/serverFunctions/inbox";

export const Route = createFileRoute("/destinos")({
  loader: () => listDestinations(),
  head: () => ({ meta: [{ title: "Destinos" }] }),
  component: DestinationsPage,
});

/**
 * Where each form of mine sends its responses: a webhook, an email to me, or
 * nowhere. Changing one happens on the form's Share & settings page.
 */
function DestinationsPage() {
  const { rows, emailReady, openAnalytics } = Route.useLoaderData();
  // Apps live beside the Gateway: apps.<domain> → data-connector.apps.<domain>.
  const connectorUrl = useRouterState({
    select: (s) => {
      const root = s.matches[0]?.loaderData as { gatewayUrl?: string | null } | undefined;
      return root?.gatewayUrl ? `https://data-connector.${new URL(root.gatewayUrl).host}/` : null;
    },
  });
  return (
    <AppShell>
      <PageHeader
        title="Destinos"
        description="Toda resposta vai para o Data Connector, na fonte Formulários. De lá ela segue para o Google Sheets e o CRM."
        actions={
          connectorUrl ? (
            <Button variant="outline" render={<a href={connectorUrl} />}>
              Abrir o Data Connector <ArrowUpRight />
            </Button>
          ) : null
        }
      />
      <AnalyticsPanel settings={openAnalytics} />
      <h2 className="text-heading font-semibold">Também direto deste app</h2>
      {rows.length === 0 ? (
        <EmptyState
          icon={<Send aria-hidden />}
          title="Nenhum formulário ainda"
          description="Crie um formulário e escolha para onde as respostas vão."
          action={<Button render={<Link to="/" />}>Ver formulários</Button>}
        />
      ) : (
        <Panel padded={false} className="overflow-hidden [&_tr]:border-border">
          <Table data-testid="destinations-table">
            <TableHeader>
              <TableRow>
                <TableHead>Formulário</TableHead>
                <TableHead>Webhook</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="hidden md:table-cell">Última entrega</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody className="ds-stagger">
              {rows.map((row) => (
                <TableRow key={row.id} data-testid="destination-row">
                  <TableCell className="max-w-56 truncate font-medium">
                    <Link to="/forms/$formId" params={{ formId: row.id }} className="hover:underline">
                      {row.title}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-56 truncate">
                    {row.webhookHost ? (
                      <span className="font-mono text-xs">{row.webhookHost}</span>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.notifyEmail && emailReady ? (
                      <StatusBadge tone="success">Ligado</StatusBadge>
                    ) : row.notifyEmail ? (
                      <StatusBadge tone="warning">Sem email no Gateway</StatusBadge>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {row.lastDelivery ? (
                      <div className="flex items-center gap-2">
                        <StatusBadge tone={row.lastDelivery.ok ? "success" : "danger"}>
                          {row.lastDelivery.ok ? "Entregue" : "Falhou"}
                        </StatusBadge>
                        <span className="text-muted-foreground">{formatDate(row.lastDelivery.at)}</span>
                        {row.failures > 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {row.failures} {row.failures === 1 ? "falha" : "falhas"}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Configurar destinos de ${row.title}`}
                      render={<Link to="/forms/$formId/settings" params={{ formId: row.id }} />}
                    >
                      <Settings2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}
    </AppShell>
  );
}

/**
 * The organization's OpenAnalytics site, loaded on every public form page:
 * the visit (link, UTMs, referrer, device, place) and the form_start and
 * form_submit events (with the form and response ids) land in it.
 */
function AnalyticsPanel({
  settings,
}: {
  settings: { scriptUrl: string | null; updatedAt: string | null; canEdit: boolean };
}) {
  const router = useRouter();
  const [script, setScript] = useState(settings.scriptUrl ?? "");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (value: string) => {
    setPending(true);
    setProblem(null);
    try {
      const saved = await saveAnalytics({ data: { script: value } });
      setScript(saved.scriptUrl ?? "");
      toast.success(saved.scriptUrl ? "OpenAnalytics ligado nos formulários" : "OpenAnalytics desligado");
      await router.invalidate();
    } catch (cause) {
      setProblem(errorMessage(cause));
    } finally {
      setPending(false);
    }
  };
  return (
    <Panel className="space-y-3" data-testid="openanalytics-panel">
      <div className="flex items-center gap-2">
        <h2 className="text-heading font-semibold">OpenAnalytics</h2>
        <StatusBadge tone={settings.scriptUrl ? "success" : "neutral"}>
          {settings.scriptUrl ? "Ligado" : "Desligado"}
        </StatusBadge>
      </div>
      <p className="text-sm text-muted-foreground">
        A página de cada formulário carrega o script do site no OpenAnalytics. A visita entra lá com link, UTMs,
        origem, aparelho, navegador e local, e o envio vira o evento <code>form_submit</code> (com{" "}
        <code>form_id</code> e <code>response_id</code>) do mesmo visitante. Também vai <code>form_start</code>{" "}
        quando a pessoa começa a responder.
      </p>
      {settings.canEdit ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save(script);
          }}
        >
          <Input
            aria-label="Script do site no OpenAnalytics"
            className="min-w-72 flex-1"
            placeholder='<script defer src="https://analytics…/script.js?siteId=…"></script>'
            value={script}
            onChange={(e) => setScript(e.target.value)}
          />
          <Button type="submit" variant="outline" pending={pending}>
            Salvar
          </Button>
          {settings.scriptUrl ? (
            <Button type="button" variant="ghost" onClick={() => void save("")}>
              Desligar
            </Button>
          ) : null}
        </form>
      ) : (
        <p className="text-sm break-all">{settings.scriptUrl ?? "Um dono ou admin liga isso aqui."}</p>
      )}
      {problem ? <p className="text-sm text-destructive">{problem}</p> : null}
    </Panel>
  );
}
