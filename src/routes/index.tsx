import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Copy, Link2, Pencil, Plus, Sparkles, Trash2, User, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/client/components/AppShell";
import { BrandBadge, BrandFilter, BrandSelect } from "@/client/components/brand";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { FormDialog } from "@/client/components/FormDialog";
import { Panel } from "@/client/components/blocks";
import { PageHeader } from "@/client/components/PageHeader";
import { RowActionsMenu } from "@/client/components/RowActionsMenu";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { DropdownMenuItem } from "@/client/components/ui/dropdown-menu";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { Textarea } from "@/client/components/ui/textarea";
import { StatusBadge, errorMessage, formatDate } from "@/client/forms/shared";
import {
  createForm,
  deleteForm,
  draftForm,
  importForm,
  duplicateForm,
  getFormsPage,
  renameForm,
} from "@/serverFunctions/forms";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { all?: boolean; empresa?: string } => ({
    all: search.all === true || search.all === "true" ? true : undefined,
    empresa: typeof search.empresa === "string" && search.empresa ? search.empresa : undefined,
  }),
  loaderDeps: ({ search }) => ({ all: search.all ?? false, empresa: search.empresa }),
  loader: ({ deps }) =>
    getFormsPage({ data: { all: deps.all, brand: deps.empresa } }),
  head: () => ({ meta: [{ title: "Forms" }] }),
  component: FormsPage,
});

type Dialog =
  | { kind: "new" }
  | { kind: "draft" }
  | { kind: "import" }
  | { kind: "rename"; id: string; title: string }
  | { kind: "delete"; id: string; title: string };

function FormsPage() {
  const { forms, isAdmin, aiOn } = Route.useLoaderData();
  const { all, empresa } = Route.useSearch();
  const router = useRouter();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, done?: string) {
    setPending(true);
    setError(null);
    try {
      await work();
      setDialog(null);
      if (done) toast.success(done);
      await router.invalidate();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  const open = (id: string) => navigate({ to: "/forms/$formId", params: { formId: id } });

  return (
    <AppShell>
      <PageHeader
        title="Forms"
        actions={
          <>
            {aiOn ? (
              <Button variant="outline" onClick={() => setDialog({ kind: "draft" })} data-testid="draft-with-ai">
                <Sparkles /> Draft with AI
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setDialog({ kind: "import" })} data-testid="import-form">
              <Link2 /> Import from URL
            </Button>
            <Button onClick={() => setDialog({ kind: "new" })} data-testid="new-form">
              <Plus /> New form
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {isAdmin ? (
          <SegmentedToggle
            items={[
              { value: "mine", label: "My forms", icon: <User /> },
              { value: "all", label: "Everyone's", icon: <Users /> },
            ]}
            value={all ? "all" : "mine"}
            showLabels
            onChange={(value) => navigate({ to: "/", search: { all: value === "all" ? true : undefined, empresa } })}
          />
        ) : null}
        <BrandFilter
          value={empresa}
          onValueChange={(value) => navigate({ to: "/", search: { all, empresa: value } })}
        />
      </div>

      {error && !dialog ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {forms.length === 0 ? (
        <EmptyState
          title={empresa ? "No forms for this company" : "No forms yet"}
          description={empresa ? "Pick another company, or set the company in a form's settings." : "Create one and it will appear here."}
          action={
            <Button onClick={() => setDialog({ kind: "new" })}>
              <Plus /> New form
            </Button>
          }
        />
      ) : (
        <Panel padded={false} className="overflow-hidden [&_tr]:border-border">
          <Table data-testid="forms-table">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Empresa</TableHead>
                <TableHead className="text-right">Responses</TableHead>
                <TableHead className="hidden sm:table-cell">{all ? "Owner" : "Updated"}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {forms.map((form) => (
                <TableRow key={form.id} data-testid="form-row">
                  <TableCell className="max-w-64 truncate font-medium">
                    <Link to="/forms/$formId" params={{ formId: form.id }} className="hover:underline">
                      {form.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={form.status} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell" data-testid="form-brand">
                    <BrandBadge brandId={form.brandId} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums" data-testid="form-responses">
                    {form.responses}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    {all ? form.ownerEmail : formatDate(form.updatedAt)}
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu label={`Actions for ${form.title}`}>
                      {form.mine ? (
                        <>
                          <DropdownMenuItem onClick={() => setDialog({ kind: "rename", id: form.id, title: form.title })}>
                            <Pencil /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              run(async () => {
                                const copy = await duplicateForm({ data: { formId: form.id } });
                                await open(copy.id);
                              }, "Form duplicated")
                            }
                          >
                            <Copy /> Duplicate
                          </DropdownMenuItem>
                        </>
                      ) : null}
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setDialog({ kind: "delete", id: form.id, title: form.title })}
                      >
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </RowActionsMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}

      {dialog?.kind === "new" ? (
        <TitleDialog
          heading="New form"
          submitLabel="Create"
          initial=""
          withBrand
          initialBrand={empresa && empresa !== "none" ? empresa : null}
          pending={pending}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(title, brand) =>
            run(async () => {
              const created = await createForm({ data: { title, brand } });
              await open(created.id);
            })
          }
        />
      ) : null}
      {dialog?.kind === "rename" ? (
        <TitleDialog
          heading="Rename form"
          submitLabel="Save"
          initial={dialog.title}
          pending={pending}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(title) => run(() => renameForm({ data: { formId: dialog.id, title } }))}
        />
      ) : null}
      {dialog?.kind === "draft" ? (
        <DraftDialog
          pending={pending}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(prompt) =>
            run(async () => {
              const created = await draftForm({ data: { prompt } });
              await open(created.id);
            })
          }
        />
      ) : null}
      {dialog?.kind === "import" ? (
        <ImportDialog
          pending={pending}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(url) =>
            run(async () => {
              const created = await importForm({ data: { url } });
              toast.success(`Imported ${created.questions} questions as a draft`);
              for (const warning of created.warnings) toast.warning(warning, { duration: 12_000 });
              await open(created.id);
            })
          }
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDialog
          title={`Delete “${dialog.title}”?`}
          confirmLabel="Delete"
          destructive
          pending={pending}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => deleteForm({ data: { formId: dialog.id } }), "Form deleted")}
        >
          Its questions and all of its responses are deleted too.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}

function TitleDialog({
  heading,
  submitLabel,
  initial,
  withBrand = false,
  initialBrand = null,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  heading: string;
  submitLabel: string;
  initial: string;
  withBrand?: boolean;
  initialBrand?: string | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (title: string, brand: string | null) => void;
}) {
  const [title, setTitle] = useState(initial);
  const [brand, setBrand] = useState<string | null>(initialBrand);
  return (
    <FormDialog
      title={heading}
      onClose={onClose}
      actions={
        <Button type="submit" form="title-form" pending={pending} data-testid="title-submit">
          {submitLabel}
        </Button>
      }
    >
      <form
        id="title-form"
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) onSubmit(title.trim(), brand);
        }}
      >
        <Label htmlFor="form-title">Name</Label>
        <Input id="form-title" autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        {withBrand ? (
          <div className="grid gap-2 pt-2">
            <Label htmlFor="form-brand">Empresa</Label>
            <BrandSelect id="form-brand" value={brand} onValueChange={setBrand} />
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
    </FormDialog>
  );
}

function DraftDialog({
  pending,
  error,
  onClose,
  onSubmit,
}: {
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (prompt: string) => void;
}) {
  const [prompt, setPrompt] = useState("");
  return (
    <FormDialog
      title="Draft a form with AI"
      onClose={onClose}
      actions={
        <Button type="submit" form="draft-form" pending={pending}>
          Draft
        </Button>
      }
    >
      <form
        id="draft-form"
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (prompt.trim()) onSubmit(prompt.trim());
        }}
      >
        <Label htmlFor="draft-prompt">What is the form for?</Label>
        <Textarea
          id="draft-prompt"
          autoFocus
          rows={4}
          value={prompt}
          maxLength={2000}
          placeholder="A sign-up form for a weekend pottery class, with skill level and dietary needs"
          onChange={(e) => setPrompt(e.target.value)}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
    </FormDialog>
  );
}

function ImportDialog({
  pending,
  error,
  onClose,
  onSubmit,
}: {
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (url: string) => void;
}) {
  const [url, setUrl] = useState("");
  return (
    <FormDialog
      title="Import a form from a link"
      onClose={onClose}
      actions={
        <Button type="submit" form="import-form" pending={pending} data-testid="import-submit">
          Import
        </Button>
      }
    >
      <form
        id="import-form"
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (url.trim()) onSubmit(url.trim());
        }}
      >
        <Label htmlFor="import-url">Page with the form</Label>
        <Input
          id="import-url"
          autoFocus
          type="url"
          value={url}
          maxLength={2000}
          placeholder="https://yoursite.com/contact"
          onChange={(e) => setUrl(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          A WordPress or any web page with a form, a Google Form or a Typeform. It copies the questions,
          options, hidden fields, colour and font into a new draft; logic and integrations aren&apos;t copied.
        </p>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </form>
    </FormDialog>
  );
}
