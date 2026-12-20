import { isAdmin } from "@every-app/sdk/server";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { forms, responses, users, webhookDeliveries } from "@/db/schema";
import {
  blankDefinition,
  definitionSchema,
  type FormDefinition,
} from "@/lib/form";
import { requireForm, type Viewer } from "./access";
import { brandFilterInput, brandInput, brandWhere, parseBrand } from "./base/brands";

const formId = z.string().uuid();

export const createFormInput = z
  .object({ title: z.string().trim().min(1, "Give the form a name").max(200), brand: brandInput })
  .strict();
export const formIdInput = z.object({ formId }).strict();
export const renameInput = z
  .object({ formId, title: z.string().trim().min(1, "Give the form a name").max(200) })
  .strict();
export const listInput = z
  .object({ all: z.boolean().default(false), brand: brandFilterInput })
  .strict();
/** A empresa é uma etiqueta: filtra e agrupa, não muda quem vê o form. */
export const brandUpdateInput = z.object({ formId, brand: brandInput }).strict();
export const saveDefinitionInput = z
  .object({ formId, definition: definitionSchema })
  .strict();
export const settingsInput = z
  .object({
    formId,
    status: z.enum(["draft", "open", "closed"]),
    closesAt: z.string().datetime().nullable(),
    responseLimit: z.number().int().min(1).max(1_000_000).nullable(),
    onePerBrowser: z.boolean(),
  })
  .strict();
export const notificationsInput = z
  .object({
    formId,
    webhookUrl: z
      .string()
      .trim()
      .max(2000)
      .refine((v) => v === "" || isWebhookUrl(v), "Use a public http(s) address"),
    notifyEmail: z.boolean(),
  })
  .strict();

export function isWebhookUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return !(
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    /^\[?[0-9a-f:.]+\]?$/.test(host)
  );
}

function randomToken(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

function newSlug(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (b) => alphabet[b % alphabet.length],
  ).join("");
}

export function parseDefinition(json: string): FormDefinition {
  return definitionSchema.parse(JSON.parse(json));
}

export async function listForms(user: Viewer, { all, brand }: z.infer<typeof listInput>) {
  const everyone = all && isAdmin(user);
  const rows = await db
    .select({
      id: forms.id,
      title: forms.title,
      status: forms.status,
      brandId: forms.brandId,
      ownerId: forms.ownerId,
      ownerEmail: users.email,
      updatedAt: forms.updatedAt,
      responses: sql<number>`(select count(*) from ${responses} where ${responses.formId} = ${forms.id})`,
    })
    .from(forms)
    .leftJoin(users, eq(users.id, forms.ownerId))
    .where(
      and(
        eq(forms.orgId, user.orgId),
        everyone ? undefined : eq(forms.ownerId, user.id),
        brandWhere(forms.brandId, brand),
      ),
    )
    .orderBy(desc(forms.updatedAt), forms.id);
  return rows.map((row) => ({ ...row, mine: row.ownerId === user.id }));
}

export async function createForm(
  user: Viewer,
  title: string,
  definition: FormDefinition = blankDefinition(title),
  brandId: string | null = null,
) {
  const id = crypto.randomUUID();
  await db.insert(forms).values({
    id,
    ownerId: user.id,
    orgId: user.orgId,
    title,
    brandId,
    slug: newSlug(),
    definition: JSON.stringify(definitionSchema.parse(definition)),
    webhookSecret: randomToken(24),
  });
  return { id };
}

const now = () => new Date().toISOString();

export async function renameForm(user: Viewer, input: z.infer<typeof renameInput>) {
  await requireForm(user, input.formId, "write");
  await db
    .update(forms)
    .set({ title: input.title, updatedAt: now() })
    .where(eq(forms.id, input.formId));
  return { id: input.formId };
}

/** A copy with the questions, logic and endings; no responses, closed to respondents. */
export async function duplicateForm(user: Viewer, input: z.infer<typeof formIdInput>) {
  const source = await requireForm(user, input.formId, "write");
  return createForm(
    user,
    `${source.title} (copy)`.slice(0, 200),
    parseDefinition(source.definition),
    source.brandId,
  );
}

export async function deleteForm(user: Viewer, input: z.infer<typeof formIdInput>) {
  await requireForm(user, input.formId, "delete");
  await db.batch([
    db.delete(webhookDeliveries).where(eq(webhookDeliveries.formId, input.formId)),
    db.delete(responses).where(eq(responses.formId, input.formId)),
    db.delete(forms).where(eq(forms.id, input.formId)),
  ]);
  return { id: input.formId };
}

export async function getForm(user: Viewer, input: z.infer<typeof formIdInput>) {
  const form = await requireForm(user, input.formId, "read");
  const [{ total }] = await db
    .select({ total: count() })
    .from(responses)
    .where(eq(responses.formId, form.id));
  const mine = form.ownerId === user.id;
  return {
    id: form.id,
    title: form.title,
    slug: form.slug,
    status: form.status,
    brandId: form.brandId,
    closesAt: form.closesAt,
    responseLimit: form.responseLimit,
    onePerBrowser: form.onePerBrowser,
    definition: parseDefinition(form.definition),
    responses: total ?? 0,
    canEdit: mine,
    // The signing secret is the owner's alone.
    webhookUrl: mine ? (form.webhookUrl ?? "") : "",
    webhookSecret: mine ? form.webhookSecret : "",
    notifyEmail: form.notifyEmail,
  };
}

export async function saveDefinition(user: Viewer, input: z.infer<typeof saveDefinitionInput>) {
  await requireForm(user, input.formId, "write");
  await db
    .update(forms)
    .set({ definition: JSON.stringify(input.definition), updatedAt: now() })
    .where(eq(forms.id, input.formId));
  return { id: input.formId };
}

export async function updateBrand(user: Viewer, input: z.infer<typeof brandUpdateInput>) {
  await requireForm(user, input.formId, "write");
  const brandId = parseBrand(input.brand);
  if (brandId !== undefined)
    await db.update(forms).set({ brandId, updatedAt: now() }).where(eq(forms.id, input.formId));
  return { id: input.formId, brandId: brandId ?? null };
}

export async function updateSettings(user: Viewer, input: z.infer<typeof settingsInput>) {
  await requireForm(user, input.formId, "write");
  const { formId: id, ...change } = input;
  await db.update(forms).set({ ...change, updatedAt: now() }).where(eq(forms.id, id));
  return { id };
}

export async function updateNotifications(
  user: Viewer,
  input: z.infer<typeof notificationsInput>,
) {
  await requireForm(user, input.formId, "write");
  await db
    .update(forms)
    .set({ webhookUrl: input.webhookUrl || null, notifyEmail: input.notifyEmail })
    .where(eq(forms.id, input.formId));
  return { id: input.formId };
}

export async function rotateWebhookSecret(user: Viewer, input: z.infer<typeof formIdInput>) {
  await requireForm(user, input.formId, "write");
  await db
    .update(forms)
    .set({ webhookSecret: randomToken(24) })
    .where(eq(forms.id, input.formId));
  return { id: input.formId };
}

export async function listDeliveries(user: Viewer, input: z.infer<typeof formIdInput>) {
  await requireForm(user, input.formId, "write");
  return db
    .select({
      id: webhookDeliveries.id,
      ok: webhookDeliveries.ok,
      httpStatus: webhookDeliveries.httpStatus,
      error: webhookDeliveries.error,
      createdAt: webhookDeliveries.createdAt,
    })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.formId, input.formId))
    .orderBy(desc(webhookDeliveries.createdAt))
    .limit(20);
}
