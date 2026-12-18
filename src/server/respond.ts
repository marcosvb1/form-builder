import { and, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { forms, responses } from "@/db/schema";
import { responseFields, type Answers } from "@/lib/form";
import { checkSubmission } from "@/lib/logic";
import { parseDefinition } from "./forms";
import { notifyResponse } from "./notify";

type FormRow = typeof forms.$inferSelect;

async function formBySlug(slug: string): Promise<FormRow | null> {
  if (!/^[a-z0-9]{6,32}$/.test(slug)) return null;
  const [form] = await db.select().from(forms).where(eq(forms.slug, slug)).limit(1);
  return form ?? null;
}

async function isAccepting(form: FormRow): Promise<boolean> {
  if (form.status !== "open") return false;
  if (form.closesAt && Date.parse(form.closesAt) <= Date.now()) return false;
  if (form.responseLimit !== null) {
    const [{ total }] = await db
      .select({ total: count() })
      .from(responses)
      .where(eq(responses.formId, form.id));
    if ((total ?? 0) >= form.responseLimit) return false;
  }
  return true;
}

/** What a respondent may see: only an accepting form's questions and screens. */
export async function publicForm(slug: string) {
  const form = await formBySlug(slug);
  if (!form || !(await isAccepting(form))) return { open: false as const };
  return {
    open: true as const,
    title: form.title,
    onePerBrowser: form.onePerBrowser,
    definition: parseDefinition(form.definition),
  };
}

export async function recordView(slug: string): Promise<void> {
  if (!/^[a-z0-9]{6,32}$/.test(slug)) return;
  await db
    .update(forms)
    .set({ views: sql`${forms.views} + 1` })
    .where(and(eq(forms.slug, slug), eq(forms.status, "open")));
}

const answerValue = z.union([
  z.string().max(10000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(500)).max(50),
]);

const submissionInput = z.object({
  answers: z.record(z.string().max(40), answerValue),
  hidden: z.record(z.string().max(40), z.string().max(500)).default({}),
  durationMs: z.number().int().min(0).max(30 * 24 * 3600 * 1000).default(0),
  browserKey: z.string().regex(/^[a-z0-9-]{8,64}$/).optional(),
});

export type SubmitResult =
  | { status: 201; body: { id: string; endingId: string | null; score: number } }
  | { status: 400 | 404 | 409 | 410 | 422; body: { error: string; errors?: Record<string, string> } };

export async function submitResponse(
  slug: string,
  raw: unknown,
  background: (work: Promise<unknown>) => void,
  env: object,
): Promise<SubmitResult> {
  const parsed = submissionInput.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: "Invalid submission" } };
  const form = await formBySlug(slug);
  if (!form) return { status: 404, body: { error: "Form not found" } };
  if (!(await isAccepting(form)))
    return { status: 410, body: { error: "This form is not accepting responses" } };
  const definition = parseDefinition(form.definition);
  const input = parsed.data;
  if (form.onePerBrowser && !input.browserKey)
    return { status: 400, body: { error: "Invalid submission" } };

  const checked = checkSubmission(definition, input.answers as Answers);
  if (Object.keys(checked.errors).length > 0)
    return { status: 422, body: { error: "Some answers need attention", errors: checked.errors } };

  const hidden: Record<string, string> = {};
  for (const name of responseFields(definition))
    if (input.hidden[name]) hidden[name] = input.hidden[name];

  const id = crypto.randomUUID();
  const submittedAt = new Date().toISOString();
  const browserKey = form.onePerBrowser ? input.browserKey! : null;
  // One statement: the limit and the one-per-browser rule hold even when two
  // respondents submit at once.
  await db.run(sql`
    insert into ${responses} (id, form_id, answers, hidden, score, ending_id, duration_ms, browser_key, submitted_at)
    select ${id}, ${form.id}, ${JSON.stringify(checked.answers)}, ${JSON.stringify(hidden)},
      ${checked.score}, ${checked.endingId}, ${input.durationMs}, ${browserKey}, ${submittedAt}
    where (${form.responseLimit} is null
        or (select count(*) from ${responses} where form_id = ${form.id}) < ${form.responseLimit})
      and (${browserKey} is null
        or not exists (select 1 from ${responses} where form_id = ${form.id} and browser_key = ${browserKey}))`);
  const [saved] = await db
    .select({ id: responses.id })
    .from(responses)
    .where(eq(responses.id, id));
  if (!saved) {
    return browserKey
      ? { status: 409, body: { error: "You already responded to this form" } }
      : { status: 410, body: { error: "This form is not accepting responses" } };
  }

  background(
    notifyResponse(
      { ...form, definition },
      { id, submittedAt, score: checked.score, endingId: checked.endingId, answers: checked.answers, hidden },
      env,
    ),
  );
  return { status: 201, body: { id, endingId: checked.endingId, score: checked.score } };
}
