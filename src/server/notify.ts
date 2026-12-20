import { sendEmail } from "@every-app/sdk/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, webhookDeliveries } from "@/db/schema";
import type { Answers, FormDefinition } from "@/lib/form";
import { formatAnswer } from "@/lib/logic";
import { emitResponse } from "./connector";

interface SavedResponse {
  id: string;
  submittedAt: string;
  score: number;
  endingId: string | null;
  answers: Answers;
  hidden: Record<string, string>;
}

interface NotifyForm {
  id: string;
  title: string;
  orgId: string;
  ownerId: string;
  webhookUrl: string | null;
  webhookSecret: string;
  notifyEmail: boolean;
  definition: FormDefinition;
}

function responsePayload(form: NotifyForm, response: SavedResponse) {
  const ending = form.definition.endings.find((e) => e.id === response.endingId);
  return {
    event: "response.created",
    form: { id: form.id, title: form.title },
    response: {
      id: response.id,
      submittedAt: response.submittedAt,
      score: response.score,
      ending: ending ? { id: ending.id, title: ending.title } : null,
      answers: form.definition.questions
        .filter((q) => response.answers[q.id] !== undefined)
        .map((q) => ({
          questionId: q.id,
          title: q.title,
          type: q.type,
          value: response.answers[q.id],
        })),
      hidden: response.hidden,
    },
  };
}

/** Hex HMAC-SHA256 of the body with the form's secret. */
export async function sign(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function deliverWebhook(form: NotifyForm, response: SavedResponse) {
  if (!form.webhookUrl) return;
  const body = JSON.stringify(responsePayload(form, response));
  let ok = false;
  let httpStatus: number | null = null;
  let error: string | null = null;
  try {
    const answer = await fetch(form.webhookUrl, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "content-type": "application/json",
        "x-signature-sha256": await sign(form.webhookSecret, body),
      },
      body,
    });
    httpStatus = answer.status;
    ok = answer.ok;
    if (!ok) error = `HTTP ${answer.status}`;
  } catch (cause) {
    error = cause instanceof Error ? cause.message.slice(0, 200) : "Request failed";
  }
  await db.insert(webhookDeliveries).values({
    id: crypto.randomUUID(),
    formId: form.id,
    responseId: response.id,
    ok,
    httpStatus,
    error,
  });
}

async function emailOwner(form: NotifyForm, response: SavedResponse, env: object) {
  if (!form.notifyEmail) return;
  const [owner] = await db.select().from(users).where(eq(users.id, form.ownerId));
  if (!owner) return;
  const lines = form.definition.questions
    .filter((q) => response.answers[q.id] !== undefined)
    .map((q) => `${q.title}\n${formatAnswer(response.answers[q.id])}\n`);
  await sendEmail({
    env,
    for: { background: true, organizationId: form.orgId },
    message: {
      to: owner.email,
      subject: `New response: ${form.title}`.slice(0, 200),
      text: [...lines, `Score: ${response.score}`].join("\n"),
    },
  });
}

/** After the response is saved; a failure here never reaches the respondent. */
export async function notifyResponse(form: NotifyForm, response: SavedResponse, env: object) {
  await Promise.allSettled([
    deliverWebhook(form, response).catch((e) => console.warn("webhook", e)),
    emailOwner(form, response, env).catch((e) => console.warn("email", e)),
    emitResponse(form, response, env).catch((e) => console.warn("data connector", e)),
  ]);
}
