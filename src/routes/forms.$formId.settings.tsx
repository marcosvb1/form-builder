import { createFileRoute, getRouteApi, useRouter } from "@tanstack/react-router";
import { ExternalLink, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BrandSelect } from "@/client/components/brand";
import { CopyButton } from "@/client/components/CopyButton";
import { SimpleSelect } from "@/client/components/SimpleSelect";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import { errorMessage, formatDate, type FormStatus } from "@/client/forms/shared";
import { lintCss } from "@/lib/cssLint";
import { TRACKING_FIELDS, cssProblem, fontName, hexColor, hiddenFieldName } from "@/lib/form";
import {
  getForm,
  getFormSite,
  getNotifications,
  rotateWebhookSecret,
  saveDefinition,
  saveFormSite,
  updateNotifications,
  updateSettings,
  updateFormBrand,
  reviewFormCss,
} from "@/serverFunctions/forms";

export const Route = createFileRoute("/forms/$formId/settings")({
  loader: async ({ params }) => {
    const [notifications, site] = await Promise.all([
      getNotifications({ data: { formId: params.formId } }).catch(() => null),
      getFormSite({ data: { formId: params.formId } }).catch(() => null),
    ]);
    return { notifications, site };
  },
  component: SettingsPage,
});

const parent = getRouteApi("/forms/$formId");

function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return {
    pending,
    async run(work: () => Promise<unknown>, done: string) {
      setPending(true);
      try {
        await work();
        toast.success(done);
        await router.invalidate();
      } catch (cause) {
        toast.error(errorMessage(cause));
      } finally {
        setPending(false);
      }
    },
  };
}

/** An ISO time as the value of a datetime-local input, in local time. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SettingsPage() {
  const form = parent.useLoaderData()!;
  const { notifications, site } = Route.useLoaderData();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/f/${form.slug}`;

  return (
    <>
      {!form.canEdit ? (
        <Alert>
          <AlertDescription>This form belongs to another member. You can look but not change it.</AlertDescription>
        </Alert>
      ) : null}
      <fieldset disabled={!form.canEdit} className="min-w-0 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Link</CardTitle>
            <CardDescription>
              {form.status === "open" ? "Anyone with the link can respond." : "Respondents see a closed message until the form is open."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 text-sm" data-testid="share-link">
              {origin ? link : `/f/${form.slug}`}
            </code>
            <CopyButton value={link} successMessage="Link copied" label="Copy link" />
            <Button variant="outline" render={<a href={`/f/${form.slug}`} target="_blank" rel="noreferrer" />}>
              <ExternalLink /> Open
            </Button>
          </CardContent>
        </Card>

        <StatusCard form={form} />
        <BrandCard form={form} />
        <HiddenFieldsCard form={form} link={link} />
        <LookCard form={form} />
        {site ? <AnalyticsSiteCard form={form} site={site} /> : null}
        {notifications ? <NotificationsCard form={form} notifications={notifications} /> : null}
      </fieldset>
    </>
  );
}

type FormData = NonNullable<Awaited<ReturnType<typeof getForm>>>;

function StatusCard({ form }: { form: FormData }) {
  const action = useAction();
  const [status, setStatus] = useState<FormStatus>(form.status);
  const [closesAt, setClosesAt] = useState(toLocalInput(form.closesAt));
  const [limit, setLimit] = useState(form.responseLimit ? String(form.responseLimit) : "");
  const [onePerBrowser, setOnePerBrowser] = useState(form.onePerBrowser);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Responses</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void action.run(
              () =>
                updateSettings({
                  data: {
                    formId: form.id,
                    status,
                    closesAt: closesAt ? new Date(closesAt).toISOString() : null,
                    responseLimit: limit ? Math.trunc(Number(limit)) : null,
                    onePerBrowser,
                  },
                }),
              "Settings saved",
            );
          }}
        >
          <div className="grid gap-2 sm:max-w-xs">
            <Label>Status</Label>
            <SimpleSelect
              label="Status"
              testId="status-select"
              value={status}
              onChange={setStatus}
              items={[
                { value: "draft", label: "Draft" },
                { value: "open", label: "Open: accepting responses" },
                { value: "closed", label: "Closed" },
              ]}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="closes-at">Close on</Label>
              <Input id="closes-at" type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="response-limit">Maximum responses</Label>
              <Input
                id="response-limit"
                type="number"
                min={1}
                placeholder="No limit"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="one-per-browser" checked={onePerBrowser} onCheckedChange={setOnePerBrowser} />
            <Label htmlFor="one-per-browser">One response per browser</Label>
          </div>
          <Button type="submit" pending={action.pending} data-testid="save-settings">
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function BrandCard({ form }: { form: FormData }) {
  const action = useAction();
  const [brand, setBrand] = useState<string | null>(form.brandId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Empresa</CardTitle>
        <CardDescription>A label for filtering and grouping forms by company. It doesn&apos;t change who can see the form.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void action.run(
              () => updateFormBrand({ data: { formId: form.id, brand: brand } }),
              "Company saved",
            );
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="form-brand">Empresa</Label>
            <BrandSelect id="form-brand" wrapperClassName="w-60" value={brand} onValueChange={setBrand} />
          </div>
          <Button type="submit" pending={action.pending} data-testid="save-brand">
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function LookCard({ form }: { form: FormData }) {
  const action = useAction();
  const theme = form.definition.theme;
  const [accent, setAccent] = useState(theme.accent);
  const [font, setFont] = useState(theme.font);
  const [css, setCss] = useState(theme.css);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const lint = useMemo(() => (css.trim() ? lintCss(css) : []), [css]);
  const review = async () => {
    setReviewing(true);
    try {
      const result = await reviewFormCss({ data: { formId: form.id, css } });
      setCss(result.css);
      setNotes(result.notes);
      toast.success("CSS reviewed. Check it and save.");
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setReviewing(false);
    }
  };
  useEffect(() => {
    setAccent(theme.accent);
    setFont(theme.font);
    setCss(theme.css);
  }, [theme.accent, theme.font, theme.css]);
  const save = (next: { accent: string; font: string; css: string }) => {
    if (next.accent && !hexColor.safeParse(next.accent).success) return setProblem("Use a colour like #5b3fd9");
    if (!fontName.safeParse(next.font).success) return setProblem("Font: letters, digits and spaces only");
    const cssIssue = next.css.length > 20000 ? "CSS is too long (20,000 characters at most)" : cssProblem(next.css);
    if (cssIssue) return setProblem(`CSS: ${cssIssue}`);
    setProblem(null);
    void action.run(
      () => saveDefinition({ data: { formId: form.id, definition: { ...form.definition, theme: next } } }),
      "Look saved",
    );
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Look</CardTitle>
        <CardDescription>
          The accent colour, font and CSS of the public page. Empty keeps the app&apos;s own. Importing a form fills
          these from its site.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save({ accent: accent.trim().toLowerCase(), font: font.trim(), css: css.trim() });
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="theme-accent">Accent colour</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pick the accent colour"
                  className="size-9 cursor-pointer rounded-md border border-border bg-transparent"
                  value={accent || "#4a5fc1"}
                  onChange={(e) => setAccent(e.target.value)}
                />
                <Input id="theme-accent" className="w-28" placeholder="#5b3fd9" value={accent} maxLength={7} onChange={(e) => setAccent(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="theme-font">Font (Google Fonts)</Label>
              <Input id="theme-font" className="w-48" placeholder="Montserrat" value={font} maxLength={40} onChange={(e) => setFont(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="theme-css">Custom CSS</Label>
            <Textarea
              id="theme-css"
              rows={10}
              className="font-mono text-xs"
              spellCheck={false}
              placeholder={'[data-fb="submit"] { border-radius: 999px; }'}
              value={css}
              onChange={(e) => setCss(e.target.value)}
              data-testid="theme-css"
            />
            <p className="text-xs text-muted-foreground">
              Applies only inside the form. Parts: <code>[data-fb=&quot;label&quot;]</code> (question),{" "}
              <code>[data-slot=&quot;input&quot;]</code>, <code>[data-slot=&quot;textarea&quot;]</code>,{" "}
              <code>[data-fb=&quot;choice&quot;]</code> (selected: <code>[aria-pressed=&quot;true&quot;]</code>),{" "}
              <code>[data-fb=&quot;submit&quot;]</code>. Fonts named here load from Google Fonts.
            </p>
            {lint.length ? (
              <ul className="space-y-0.5 text-xs text-warning" data-testid="css-lint">
                {lint.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : null}
            {notes.length ? (
              <div className="rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground" data-testid="css-notes">
                <p className="font-medium text-foreground">AI review</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="outline" pending={action.pending}>
              Save
            </Button>
            {css.trim() ? (
              <Button type="button" variant="outline" pending={reviewing} onClick={() => void review()} data-testid="review-css">
                <Sparkles /> Review with AI
              </Button>
            ) : null}
            {accent || font || css ? (
              <Button type="button" variant="ghost" onClick={() => save({ accent: "", font: "", css: "" })}>
                Reset
              </Button>
            ) : null}
          </div>
        </form>
        {problem ? <p className="mt-2 text-sm text-destructive">{problem}</p> : null}
      </CardContent>
    </Card>
  );
}

type SiteData = NonNullable<Awaited<ReturnType<typeof getFormSite>>>;

const DEFAULT_SITE = "__default";

function AnalyticsSiteCard({ form, site }: { form: FormData; site: SiteData }) {
  const action = useAction();
  const current = site.siteId ?? DEFAULT_SITE;
  const [choice, setChoice] = useState(current);
  const [typed, setTyped] = useState(site.siteId ?? "");
  useEffect(() => {
    setChoice(current);
    setTyped(site.siteId ?? "");
  }, [current, site.siteId]);
  if (!site.enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>OpenAnalytics site</CardTitle>
          <CardDescription>
            Visits and events go to OpenAnalytics once an admin pastes its script in Destinos.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const sites = site.sites;
  const nameOf = (id: string | null | undefined) => sites?.find((s) => s.id === id)?.name ?? id ?? "";
  const items = [
    { value: DEFAULT_SITE, label: `Default (${nameOf(site.defaultSiteId) || "organization's site"})` },
    ...(sites ?? [])
      .filter((s) => s.id !== site.defaultSiteId)
      .map((s) => ({ value: s.id, label: s.domain ? `${s.name} · ${s.domain}` : s.name })),
  ];
  const save = (siteId: string | null) =>
    action.run(() => saveFormSite({ data: { formId: form.id, siteId } }), "OpenAnalytics site saved");
  return (
    <Card>
      <CardHeader>
        <CardTitle>OpenAnalytics site</CardTitle>
        <CardDescription>
          Where this form&apos;s visits, form_start and form_submit are counted, such as its brand&apos;s site. That
          site must allow this app&apos;s domain.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (sites) void save(choice === DEFAULT_SITE ? null : choice);
            else void save(typed.trim() || null);
          }}
        >
          {sites ? (
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label>Site</Label>
              <SimpleSelect value={choice} onChange={setChoice} items={items} label="OpenAnalytics site" testId="oa-site" />
            </div>
          ) : (
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label htmlFor="oa-site-id">Site id (empty uses the default)</Label>
              <Input id="oa-site-id" value={typed} maxLength={80} placeholder={site.defaultSiteId ?? ""} onChange={(e) => setTyped(e.target.value)} />
            </div>
          )}
          <Button type="submit" variant="outline" pending={action.pending}>
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function HiddenFieldRow({
  name,
  setting,
  pending,
  onSave,
  onRemove,
}: {
  name: string;
  setting: { fixed: boolean; value: string };
  pending: boolean;
  onSave: (setting: { fixed: boolean; value: string }) => void;
  onRemove: () => void;
}) {
  const [fixed, setFixed] = useState(setting.fixed);
  const [value, setValue] = useState(setting.value);
  const changed = fixed !== setting.fixed || value !== setting.value;
  return (
    <form
      className="flex flex-wrap items-center gap-2 px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ fixed, value: value.trim() });
      }}
    >
      <code className="min-w-28 text-sm font-medium">{name}</code>
      <SimpleSelect
        label={`Where ${name} comes from`}
        className="w-40"
        value={fixed ? "fixed" : "link"}
        onChange={(next) => setFixed(next === "fixed")}
        items={[
          { value: "link", label: "From the link" },
          { value: "fixed", label: "Fixed value" },
        ]}
      />
      <Input
        aria-label={`Value of ${name}`}
        className="min-w-40 flex-1"
        maxLength={500}
        placeholder={fixed ? "Value saved on every response" : "Default when the link has none (optional)"}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      {changed ? (
        <Button type="submit" size="sm" variant="outline" pending={pending} disabled={fixed && !value.trim()}>
          Save
        </Button>
      ) : null}
      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${name}`} onClick={onRemove}>
        <X />
      </Button>
    </form>
  );
}

function HiddenFieldsCard({ form, link }: { form: FormData; link: string }) {
  const action = useAction();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const fields = form.definition.hiddenFields;
  const values = form.definition.fieldValues;
  const save = (hiddenFields: string[], fieldValues = values) =>
    action.run(
      () =>
        saveDefinition({
          data: { formId: form.id, definition: { ...form.definition, hiddenFields, fieldValues } },
        }),
      "Hidden fields saved",
    );
  const fromLink = fields.filter((f) => !values[f]?.fixed);
  const example = fromLink.length ? `${link}?${fromLink.map((f) => `${f}=xxxxx`).join("&")}` : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Hidden fields</CardTitle>
        <CardDescription>
          Your own fields, saved with each response: a fixed value, or the link&apos;s parameter of that name with an optional default.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <p className="text-sm text-muted-foreground">
            Kept on every response, no setup needed: the page&apos;s <code>url</code> and every parameter of the link,
            under its own name. Visits, referrer and device are measured in OpenAnalytics.
          </p>
          <div className="flex flex-wrap gap-1.5" data-testid="tracking-fields">
            {["url", ...TRACKING_FIELDS, "gclid", "fbclid", "lc_link", "…"].map((field) => (
              <Badge key={field} variant="outline">
                {field}
              </Badge>
            ))}
          </div>
        </div>
        {fields.length ? (
          <div className="divide-y divide-border rounded-md border border-border" data-testid="own-hidden-fields">
            {fields.map((field) => (
              <HiddenFieldRow
                key={`${field}:${JSON.stringify(values[field] ?? null)}`}
                name={field}
                setting={values[field] ?? { fixed: false, value: "" }}
                pending={action.pending}
                onSave={(setting) => {
                  const next = { ...values };
                  if (!setting.fixed && !setting.value) delete next[field];
                  else next[field] = setting;
                  void save(fields, next);
                }}
                onRemove={() => {
                  const next = { ...values };
                  delete next[field];
                  void save(fields.filter((f) => f !== field), next);
                }}
              />
            ))}
          </div>
        ) : null}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = hiddenFieldName.safeParse(name.trim());
            if (!parsed.success) return setProblem(parsed.error.issues[0]!.message);
            if (fields.includes(parsed.data)) return setProblem("Already added");
            setProblem(null);
            setName("");
            void save([...fields, parsed.data]);
          }}
        >
          <Input aria-label="Hidden field name" placeholder="source" className="max-w-48" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="outline" pending={action.pending}>
            <Plus /> Add
          </Button>
        </form>
        {problem ? <p className="text-sm text-destructive">{problem}</p> : null}
        {example ? (
          <p className="text-sm break-all text-muted-foreground" data-testid="hidden-example">
            {example}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function NotificationsCard({
  form,
  notifications,
}: {
  form: FormData;
  notifications: Awaited<ReturnType<typeof getNotifications>>;
}) {
  const action = useAction();
  const [webhookUrl, setWebhookUrl] = useState(form.webhookUrl);
  const [notifyEmail, setNotifyEmail] = useState(form.notifyEmail);
  const save = (next: { webhookUrl: string; notifyEmail: boolean }) =>
    action.run(() => updateNotifications({ data: { formId: form.id, ...next } }), "Notifications saved");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Switch
              id="notify-email"
              checked={notifyEmail}
              disabled={!notifications.emailReady}
              onCheckedChange={(checked) => {
                setNotifyEmail(checked);
                void save({ webhookUrl, notifyEmail: checked });
              }}
            />
            <Label htmlFor="notify-email">Email me each new response</Label>
          </div>
          {!notifications.emailReady ? (
            <p className="text-sm text-muted-foreground" data-testid="email-off">
              Email isn't set up on your Gateway yet.
            </p>
          ) : null}
        </div>

        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save({ webhookUrl, notifyEmail });
          }}
        >
          <Label htmlFor="webhook-url">Webhook URL</Label>
          <div className="flex gap-2">
            <Input
              id="webhook-url"
              type="url"
              placeholder="https://example.com/hooks/forms"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
            <Button type="submit" variant="outline" pending={action.pending} data-testid="save-webhook">
              Save
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          <Label>Signing secret</Label>
          <p className="text-sm text-muted-foreground">
            Each delivery carries an <code>X-Signature-SHA256</code> header: the hex HMAC-SHA256 of the body with this secret.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 text-sm" data-testid="webhook-secret">
              {form.webhookSecret}
            </code>
            <CopyButton value={form.webhookSecret} successMessage="Secret copied" label="Copy secret" />
            <Button
              variant="outline"
              pending={action.pending}
              onClick={() => action.run(() => rotateWebhookSecret({ data: { formId: form.id } }), "New secret made")}
            >
              <RefreshCw /> New secret
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium">Recent deliveries</h3>
          {notifications.deliveries.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border text-sm" data-testid="deliveries">
              {notifications.deliveries.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2" data-testid="delivery">
                  <span>{formatDate(d.createdAt)}</span>
                  {d.ok ? (
                    <Badge variant="success">Delivered {d.httpStatus}</Badge>
                  ) : (
                    <Badge variant="destructive" title={d.error ?? undefined}>
                      Failed{d.httpStatus ? ` ${d.httpStatus}` : ""}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
