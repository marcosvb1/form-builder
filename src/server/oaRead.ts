// A form's visits and events, read from the organization's OpenAnalytics site
// (the Form Builder keeps no counter of its own): the public page loads the
// site's script, and the Runner reports form_start and form_submit with the
// form's id. Apps can't call one another's hosts, so the reads go through the
// Data Connector (data-connector.<gateway host>/api/openanalytics), which
// answers OpenAnalytics' `/api/read` with the Data Connector's key.
import { gatewayUrl } from "@every-app/sdk/server";
import { scriptForForm } from "./analytics";

export interface ReadEnv {
  GATEWAY_URL?: string;
  OPENANALYTICS_READ_KEY?: string;
}

/** Where reads go: the Data Connector beside this app, on the Gateway's host. */
export function readBase(env: ReadEnv): string {
  const gateway = new URL(gatewayUrl(env));
  return `${gateway.protocol}//data-connector.${gateway.host}/api/openanalytics`;
}

interface RankRow {
  key: string;
  value: number;
}

export type FormAnalytics =
  | {
      status: "ok";
      days: number;
      visitors: number;
      views: number;
      starts: number;
      submits: number;
      sources: RankRow[];
      devices: RankRow[];
      reportUrl: string;
    }
  | { status: "unavailable"; reason: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const TIME_ZONE = "America/Sao_Paulo";

class ReadError extends Error {}

async function read(base: string, key: string, path: string, params: Record<string, string>) {
  const url = new URL(`${base}/api/read/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = await fetch(url, {
    headers: { "x-read-key": key, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) throw new ReadError("The Data Connector refused the read key (OPENANALYTICS_READ_KEY).");
  if (!response.ok) {
    const said = ((await response.json().catch(() => null)) as { error?: string } | null)?.error;
    throw new ReadError(said ?? `The Data Connector answered ${response.status} reading ${path}.`);
  }
  return (await response.json()) as { data?: unknown };
}

type Item = Record<string, unknown>;
const itemsOf = (answer: { data?: unknown }): Item[] => {
  const data = answer.data as { items?: Item[] } | Item[] | undefined;
  return Array.isArray(data) ? data : (data?.items ?? []);
};
const labelOf = (item: Item) => String(item.label ?? item.name ?? item.eventName ?? item.value ?? item.key ?? "—") || "—";
const countOf = (item: Item, ...keys: string[]) => {
  for (const key of keys) if (typeof item[key] === "number" || typeof item[key] === "string") return Number(item[key]) || 0;
  return 0;
};

export function rank(answer: { data?: unknown }): RankRow[] {
  return itemsOf(answer)
    .map((item) => ({ key: labelOf(item), value: countOf(item, "visitors", "count", "value") }))
    .filter((row) => row.value > 0);
}

/** form_start and form_submit counts from an event-types answer. */
export function eventCounts(answer: { data?: unknown }): { starts: number; submits: number } {
  let starts = 0;
  let submits = 0;
  for (const item of itemsOf(answer)) {
    const name = labelOf(item);
    const n = countOf(item, "count", "events", "total", "visitors");
    if (name === "form_start") starts += n;
    if (name === "form_submit") submits += n;
  }
  return { starts, submits };
}

export async function formAnalytics(
  env: ReadEnv,
  form: { id: string; slug: string; orgId: string; analyticsSiteId: string | null },
  days = 90,
  now = Date.now(),
): Promise<FormAnalytics> {
  const script = await scriptForForm(form);
  if (!script)
    return { status: "unavailable", reason: "OpenAnalytics isn't on for forms yet: an admin turns it on in Destinos." };
  const key = env.OPENANALYTICS_READ_KEY?.trim();
  if (!key) return { status: "unavailable", reason: "Visits come from OpenAnalytics once its read key is set (OPENANALYTICS_READ_KEY)." };
  const url = new URL(script);
  const siteId = url.searchParams.get("siteId")!;
  const common = {
    siteId,
    timeZone: TIME_ZONE,
    from: String(now - days * DAY_MS),
    to: String(now),
  };
  const onPage = `page.path eq "/f/${form.slug}"`;
  try {
    const base = readBase(env);
    const [overview, events, sources, devices] = await Promise.all([
      read(base, key, "overview", { ...common, filter: onPage }),
      read(base, key, "event-types", { ...common, filter: `property("form_id") eq "${form.id}"` }),
      read(base, key, "overview-source-channel", { ...common, filter: onPage, limit: "8" }),
      read(base, key, "overview-client-device-type", { ...common, filter: onPage, limit: "5" }),
    ]);
    const metrics = (overview.data ?? {}) as { views?: number; visitors?: number };
    return {
      status: "ok",
      days,
      visitors: Number(metrics.visitors ?? 0),
      views: Number(metrics.views ?? 0),
      ...eventCounts(events),
      sources: rank(sources),
      devices: rank(devices),
      reportUrl: `${url.origin}/`,
    };
  } catch (error) {
    return {
      status: "unavailable",
      reason: error instanceof ReadError ? error.message : "Couldn't reach OpenAnalytics just now.",
    };
  }
}

interface OaSite {
  id: string;
  name: string;
  domain: string;
}

/** The OpenAnalytics sites the read key sees, or null when they can't be read. */
export async function listSites(env: ReadEnv): Promise<OaSite[] | null> {
  const key = env.OPENANALYTICS_READ_KEY?.trim();
  if (!key) return null;
  try {
    const answer = await read(readBase(env), key, "sites", {});
    return itemsOf(answer)
      .filter((item) => typeof item.id === "string")
      .map((item) => ({ id: String(item.id), name: String(item.name ?? item.id), domain: String(item.domain ?? "") }));
  } catch {
    return null;
  }
}
