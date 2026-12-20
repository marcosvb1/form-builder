import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { responses } from "@/db/schema";
import { responseFields, type Answers, type FormDefinition } from "@/lib/form";
import { formatAnswer } from "@/lib/logic";
import { requireForm, type Viewer } from "./access";
import { formAnalytics, type ReadEnv } from "./oaRead";
import { parseDefinition } from "./forms";

const formId = z.string().uuid();

export const listResponsesInput = z
  .object({
    formId,
    sort: z.enum(["submittedAt", "score", "durationMs"]).default("submittedAt"),
    dir: z.enum(["asc", "desc"]).default("desc"),
    page: z.number().int().min(1).max(100000).default(1),
  })
  .strict();
export const responseInput = z.object({ formId, responseId: z.string().uuid() }).strict();
export const deleteResponsesInput = z
  .object({ formId, responseIds: z.array(z.string().uuid()).min(1).max(100) })
  .strict();

const PAGE_SIZE = 10;

function endingTitle(definition: FormDefinition, endingId: string | null) {
  return definition.endings.find((e) => e.id === endingId)?.title ?? "";
}

export async function summary(user: Viewer, input: { formId: string }, env: ReadEnv = {}) {
  const form = await requireForm(user, input.formId, "read");
  const definition = parseDefinition(form.definition);
  const rows = await db
    .select({ answers: responses.answers, durationMs: responses.durationMs })
    .from(responses)
    .where(eq(responses.formId, form.id))
    .orderBy(desc(responses.submittedAt))
    .limit(5000);
  const all = rows.map((r) => JSON.parse(r.answers) as Answers);
  const submissions = rows.length;
  const avgMs = submissions ? rows.reduce((s, r) => s + r.durationMs, 0) / submissions : 0;

  const questions = definition.questions
    .filter((q) => q.type !== "statement")
    .map((q) => {
      const values = all.map((a) => a[q.id]).filter((v) => v !== undefined);
      const base = { id: q.id, title: q.title, type: q.type, answered: values.length };
      if (q.type === "multiple_choice" || q.type === "dropdown" || q.type === "yes_no") {
        const labels =
          q.type === "yes_no" ? ["Yes", "No"] : q.choices.map((c) => c.label);
        const counts = new Map(labels.map((l) => [l, 0]));
        let other = 0;
        for (const value of values) {
          const picked =
            typeof value === "boolean" ? [value ? "Yes" : "No"] : Array.isArray(value) ? value : [String(value)];
          for (const label of picked)
            if (counts.has(label)) counts.set(label, counts.get(label)! + 1);
            else other += 1;
        }
        const options = [...counts].map(([label, n]) => ({ label, count: n }));
        if (other) options.push({ label: "Other", count: other });
        return { ...base, kind: "choices" as const, options };
      }
      if (q.type === "rating" || q.type === "opinion_scale" || q.type === "number") {
        const numbers = values.map(Number).filter(Number.isFinite);
        const average = numbers.length ? numbers.reduce((s, n) => s + n, 0) / numbers.length : null;
        return {
          ...base,
          kind: "average" as const,
          average,
          outOf: q.type === "rating" ? q.steps : q.type === "opinion_scale" ? q.scaleEnd : null,
        };
      }
      return { ...base, kind: "text" as const, latest: values.slice(0, 20).map(formatAnswer) };
    });

  const visits = await formAnalytics(env, form);
  const visitors = visits.status === "ok" ? visits.visitors : null;
  return {
    visits,
    submissions,
    completionRate: visitors ? Math.min(1, submissions / visitors) : null,
    averageSeconds: Math.round(avgMs / 1000),
    questions,
  };
}

export async function listResponses(user: Viewer, input: z.infer<typeof listResponsesInput>) {
  const form = await requireForm(user, input.formId, "read");
  const definition = parseDefinition(form.definition);
  const column = responses[input.sort];
  const order = input.dir === "asc" ? asc(column) : desc(column);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(responses)
      .where(eq(responses.formId, form.id))
      .orderBy(order, desc(responses.id))
      .limit(PAGE_SIZE)
      .offset((input.page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(responses).where(eq(responses.formId, form.id)),
  ]);
  const first = definition.questions.find((q) => q.type !== "statement");
  return {
    total: total ?? 0,
    pageSize: PAGE_SIZE,
    firstQuestion: first?.title ?? null,
    rows: rows.map((r) => ({
      id: r.id,
      submittedAt: r.submittedAt,
      score: r.score,
      durationMs: r.durationMs,
      ending: endingTitle(definition, r.endingId),
      preview: first ? formatAnswer((JSON.parse(r.answers) as Answers)[first.id]) : "",
    })),
  };
}

export async function getResponse(user: Viewer, input: z.infer<typeof responseInput>) {
  const form = await requireForm(user, input.formId, "read");
  const definition = parseDefinition(form.definition);
  const [row] = await db
    .select()
    .from(responses)
    .where(and(eq(responses.id, input.responseId), eq(responses.formId, form.id)));
  if (!row) return null;
  const answers = JSON.parse(row.answers) as Answers;
  return {
    id: row.id,
    submittedAt: row.submittedAt,
    score: row.score,
    durationMs: row.durationMs,
    ending: endingTitle(definition, row.endingId),
    hidden: Object.entries(JSON.parse(row.hidden) as Record<string, string>),
    answers: definition.questions
      .filter((q) => q.type !== "statement")
      .map((q) => ({ id: q.id, title: q.title, value: formatAnswer(answers[q.id]) })),
  };
}

export async function deleteResponses(user: Viewer, input: z.infer<typeof deleteResponsesInput>) {
  const form = await requireForm(user, input.formId, "write");
  await db
    .delete(responses)
    .where(and(eq(responses.formId, form.id), inArray(responses.id, input.responseIds)));
  return { deleted: input.responseIds.length };
}

function csvCell(value: string | number): string {
  let text = String(value);
  // Spreadsheet apps run cells that start with these as formulas.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function exportCsv(user: Viewer, input: { formId: string }) {
  const form = await requireForm(user, input.formId, "read");
  const definition = parseDefinition(form.definition);
  const questions = definition.questions.filter((q) => q.type !== "statement");
  const rows = await db
    .select()
    .from(responses)
    .where(eq(responses.formId, form.id))
    .orderBy(asc(responses.submittedAt));
  // The form's own hidden fields, then url and every link parameter some
  // response has, so a form shared without tags grows no empty columns.
  const parsedHidden = rows.map((r) => JSON.parse(r.hidden) as Record<string, string>);
  const seen = new Set(parsedHidden.flatMap((h) => Object.keys(h)));
  const fields = [
    ...definition.hiddenFields,
    ...responseFields(definition).filter((name) => !definition.hiddenFields.includes(name) && seen.has(name)),
    ...[...seen].filter((name) => !responseFields(definition).includes(name)).sort(),
  ];
  const header = [
    "Response ID",
    "Submitted at",
    "Score",
    "Ending",
    "Seconds to complete",
    ...questions.map((q) => q.title),
    ...fields,
  ];
  const body = rows.map((r, index) => {
    const answers = JSON.parse(r.answers) as Answers;
    const hidden = parsedHidden[index]!;
    return [
      r.id,
      r.submittedAt,
      r.score,
      endingTitle(definition, r.endingId),
      Math.round(r.durationMs / 1000),
      ...questions.map((q) => formatAnswer(answers[q.id])),
      ...fields.map((name) => hidden[name] ?? ""),
    ];
  });
  return { title: form.title, csv: toCsv([header, ...body]) };
}
