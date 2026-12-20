import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { brandId } from "./columns";

const timestamp = (name: string) =>
  text(name)
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** Members the app has seen, keyed by the Gateway's user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  orgId: text("org_id").notNull(),
  createdAt: timestamp("created_at"),
});

export const forms = sqliteTable(
  "forms",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    orgId: text("org_id").notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    status: text("status", { enum: ["draft", "open", "closed"] })
      .notNull()
      .default("draft"),
    closesAt: text("closes_at"),
    responseLimit: integer("response_limit"),
    onePerBrowser: integer("one_per_browser", { mode: "boolean" })
      .notNull()
      .default(false),
    /** FormDefinition JSON (src/lib/form.ts). */
    definition: text("definition").notNull(),
    views: integer("views").notNull().default(0),
    webhookUrl: text("webhook_url"),
    webhookSecret: text("webhook_secret").notNull(),
    notifyEmail: integer("notify_email", { mode: "boolean" })
      .notNull()
      .default(false),
    /** OpenAnalytics site this form counts in; null uses the organization's. */
    analyticsSiteId: text("analytics_site_id"),
    /** Empresa do form (etiqueta da lista do design system); nula = sem empresa. Não muda acesso. */
    brandId: brandId(),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (t) => [
    uniqueIndex("forms_slug").on(t.slug),
    index("forms_owner").on(t.orgId, t.ownerId),
  ],
);

export const responses = sqliteTable(
  "responses",
  {
    id: text("id").primaryKey(),
    formId: text("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    /** Answers JSON keyed by question id. */
    answers: text("answers").notNull(),
    hidden: text("hidden").notNull().default("{}"),
    score: integer("score").notNull().default(0),
    endingId: text("ending_id"),
    durationMs: integer("duration_ms").notNull().default(0),
    browserKey: text("browser_key"),
    submittedAt: timestamp("submitted_at"),
  },
  (t) => [
    index("responses_form").on(t.formId, t.submittedAt),
    index("responses_browser").on(t.formId, t.browserKey),
  ],
);

export const webhookDeliveries = sqliteTable(
  "webhook_deliveries",
  {
    id: text("id").primaryKey(),
    formId: text("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    responseId: text("response_id").notNull(),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    httpStatus: integer("http_status"),
    error: text("error"),
    createdAt: timestamp("created_at"),
  },
  (t) => [index("deliveries_form").on(t.formId, t.createdAt)],
);

/**
 * The organization's OpenAnalytics site: its script address
 * (…/script.js?siteId=…), loaded on every public form page so the visit
 * (link, referrer, device, place) and the submission are one visitor's.
 */
export const analyticsSettings = sqliteTable("analytics_settings", {
  orgId: text("org_id").primaryKey(),
  scriptUrl: text("script_url").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at"),
});
