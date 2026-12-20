import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { forms, responses } from "@/db/schema";
import type { Answers } from "@/lib/form";
import { formatAnswer } from "@/lib/logic";
import type { Viewer } from "./access";
import { parseDefinition } from "./forms";

// The views across all of a member's forms: every submission (Envios) and
// where each form sends its responses (Destinos). Both read only the forms
// the member owns, like the forms list, so nobody sees another member's
// responses or webhook addresses here.

export const listSubmissionsInput = z
  .object({ page: z.number().int().min(1).max(100000).default(1) })
  .strict();

const PAGE_SIZE = 20;

const mine = (user: Viewer) => and(eq(forms.orgId, user.orgId), eq(forms.ownerId, user.id));

export async function listSubmissions(user: Viewer, input: z.infer<typeof listSubmissionsInput>) {
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: responses.id,
        formId: responses.formId,
        answers: responses.answers,
        score: responses.score,
        durationMs: responses.durationMs,
        submittedAt: responses.submittedAt,
      })
      .from(responses)
      .innerJoin(forms, eq(forms.id, responses.formId))
      .where(mine(user))
      .orderBy(desc(responses.submittedAt), desc(responses.id))
      .limit(PAGE_SIZE)
      .offset((input.page - 1) * PAGE_SIZE),
    db
      .select({ total: count() })
      .from(responses)
      .innerJoin(forms, eq(forms.id, responses.formId))
      .where(mine(user)),
  ]);
  const formIds = [...new Set(rows.map((r) => r.formId))];
  const owned = formIds.length
    ? await db
        .select({ id: forms.id, title: forms.title, definition: forms.definition })
        .from(forms)
        .where(and(mine(user), inArray(forms.id, formIds)))
    : [];
  const byId = new Map(
    owned.map((f) => {
      const first = parseDefinition(f.definition).questions.find((q) => q.type !== "statement");
      return [f.id, { title: f.title, first }] as const;
    }),
  );
  return {
    total: total ?? 0,
    pageSize: PAGE_SIZE,
    rows: rows.map((r) => {
      const form = byId.get(r.formId);
      const first = form?.first;
      return {
        id: r.id,
        formId: r.formId,
        formTitle: form?.title ?? "",
        submittedAt: r.submittedAt,
        score: r.score,
        durationMs: r.durationMs,
        preview: first ? formatAnswer((JSON.parse(r.answers) as Answers)[first.id]) : "",
      };
    }),
  };
}

export async function listDestinations(user: Viewer) {
  const rows = await db
    .select({
      id: forms.id,
      title: forms.title,
      status: forms.status,
      webhookUrl: forms.webhookUrl,
      notifyEmail: forms.notifyEmail,
      // Written out with table names: inside a subquery drizzle leaves the
      // columns unqualified, and "id" would then mean the delivery's id.
      lastAt: sql<string | null>`(select max(d.created_at) from webhook_deliveries d where d.form_id = "forms"."id")`,
      lastOk: sql<number | null>`(select d.ok from webhook_deliveries d where d.form_id = "forms"."id" order by d.created_at desc limit 1)`,
      failures: sql<number>`(select count(*) from webhook_deliveries d where d.form_id = "forms"."id" and d.ok = 0)`,
    })
    .from(forms)
    .where(mine(user))
    .orderBy(desc(forms.updatedAt), forms.id);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    webhookHost: r.webhookUrl ? new URL(r.webhookUrl).host : null,
    notifyEmail: r.notifyEmail,
    lastDelivery: r.lastAt ? { at: r.lastAt, ok: r.lastOk === 1 } : null,
    failures: r.failures,
  }));
}
