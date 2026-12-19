import { emit } from "@every-app/sdk/server";
import type { Answers, FormDefinition } from "@/lib/form";
import { formatAnswer } from "@/lib/logic";

/**
 * Every response goes to the Data Connector, which keeps it as the "Formulários"
 * source and sends it on to its destinations (Google Sheets, the CRM). The
 * apps share no database, so it travels as a Gateway event,
 * `app.form-builder.response.submitted`, which the Data Connector subscribes
 * to. The event is the contract between the two apps: keep RESPONSE_EVENT and
 * the shape of `responseEvent()` in step with data-connector's
 * src/server/forms.ts.
 */
export const RESPONSE_EVENT = "response.submitted";

/** The Gateway refuses event data over 8 KiB; the answers are cut to fit. */
const MAX_EVENT_BYTES = 7_500;
const MAX_ANSWER_CHARS = 500;

interface EventForm {
  id: string;
  title: string;
  ownerId: string;
  definition: FormDefinition;
}

interface EventResponse {
  id: string;
  submittedAt: string;
  score: number;
  endingId: string | null;
  answers: Answers;
  hidden: Record<string, string>;
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * The event's data. Answers and hidden fields are lists of pairs, never
 * objects keyed by the respondent's or the form's words: the Gateway refuses
 * a key that looks like a credential (a hidden field named "token").
 */
export function responseEvent(form: EventForm, response: EventResponse) {
  const questions = form.definition.questions.filter((q) => q.type !== "statement");
  const emailQuestion = questions.find((q) => q.type === "email");
  const nameQuestion = questions.find(
    (q) => q.type === "short_text" && /\b(nome|name)\b/i.test(q.title),
  );
  const value = (id: string | undefined) =>
    id && response.answers[id] !== undefined ? formatAnswer(response.answers[id]) : "";
  const ending = form.definition.endings.find((e) => e.id === response.endingId);
  const data = {
    form_id: form.id,
    form_title: form.title,
    owner_id: form.ownerId,
    response_id: response.id,
    submitted_at: response.submittedAt,
    score: response.score,
    ending: ending?.title ?? "",
    email: value(emailQuestion?.id).trim().toLowerCase(),
    name: value(nameQuestion?.id).trim(),
    answers: questions
      .filter((q) => response.answers[q.id] !== undefined)
      .map((q) => [cut(q.title, 200), cut(formatAnswer(response.answers[q.id]), MAX_ANSWER_CHARS)]),
    hidden: Object.entries(response.hidden).map(([k, v]) => [k, cut(v, 200)]),
    truncated: false,
  };
  // Drop link parameters past the first 20, then answers from the end, until it fits, and say so.
  while (new TextEncoder().encode(JSON.stringify(data)).length > MAX_EVENT_BYTES && data.hidden.length > 20) {
    data.hidden.pop();
    data.truncated = true;
  }
  while (new TextEncoder().encode(JSON.stringify(data)).length > MAX_EVENT_BYTES && data.answers.length) {
    data.answers.pop();
    data.truncated = true;
  }
  return data;
}

/** After the response is saved; a respondent never waits on it. */
export async function emitResponse(
  form: EventForm & { orgId: string },
  response: EventResponse,
  env: object,
) {
  await emit({
    env,
    // A respondent is not a member: the work is the organization's.
    for: { background: true, organizationId: form.orgId },
    event: RESPONSE_EVENT,
    data: responseEvent(form, response),
  });
}
