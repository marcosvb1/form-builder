import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { integrationStatus, isAdmin } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { formFor, rememberUser } from "@/server/access";
import * as ai from "@/server/ai";
import * as cssReview from "@/server/cssReview";
import * as forms from "@/server/forms";
import * as formSite from "@/server/formSite";
import * as importer from "@/server/importer";
import { brandForHost } from "@/lib/brands";

// Each runs behind ensureUserMiddleware: `context.user` is the member the
// Gateway signed in, and every query checks what they may do with the form.

export const getFormsPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.listInput.parse(data ?? {}))
  .handler(async ({ data, context: { user } }) => {
    await rememberUser(user);
    const [list, aiOn] = await Promise.all([forms.listForms(user, data), ai.aiReady(env)]);
    return { forms: list, isAdmin: isAdmin(user), aiOn };
  });

export const createForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.createFormInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await rememberUser(user);
    return forms.createForm(user, data.title, undefined, data.brand ?? null);
  });

export const draftForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => ai.draftInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await rememberUser(user);
    const draft = await ai.draftDefinition(env, data.prompt);
    return forms.createForm(user, draft.title, draft.definition);
  });

/** Copies a form from another page into a new draft of this member's. */
export const importForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => importer.importInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await rememberUser(user);
    const imported = await cssReview.reviewImported(env, await importer.importFromUrl(data.url), data.url);
    // A marca do site de onde veio o form, quando o domínio é de uma das marcas.
    const brand = brandForHost(data.url)?.id ?? null;
    const { id } = await forms.createForm(user, imported.title, imported.definition, brand);
    return { id, warnings: imported.warnings, questions: imported.definition.questions.length };
  });

/** The workspace's model cleans a form's CSS; nothing is saved until the member saves. */
export const reviewFormCss = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cssReview.reviewInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await formFor(user, data.formId, "write"))) throw new Error("You can't change this form.");
    try {
      return await cssReview.reviewCss(env, data.css);
    } catch (error) {
      if (error instanceof cssReview.ReviewError) throw new Error(error.message);
      throw error;
    }
  });

export const renameForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.renameInput.parse(data))
  .handler(({ data, context: { user } }) => forms.renameForm(user, data));

export const duplicateForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(({ data, context: { user } }) => forms.duplicateForm(user, data));

export const deleteForm = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(({ data, context: { user } }) => forms.deleteForm(user, data));

/** The form for its pages, or null when this member may not see it. */
export const getForm = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await formFor(user, data.formId, "read"))) return null;
    return forms.getForm(user, data);
  });

export const saveDefinition = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.saveDefinitionInput.parse(data))
  .handler(({ data, context: { user } }) => forms.saveDefinition(user, data));

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.settingsInput.parse(data))
  .handler(({ data, context: { user } }) => forms.updateSettings(user, data));

export const updateFormBrand = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.brandUpdateInput.parse(data))
  .handler(({ data, context: { user } }) => forms.updateBrand(user, data));

export const getNotifications = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const deliveries = await forms.listDeliveries(user, data);
    let emailReady = false;
    try {
      emailReady = (await integrationStatus({ env, provider: "email" })).ready;
    } catch {
      emailReady = false;
    }
    return { deliveries, emailReady };
  });

export const updateNotifications = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.notificationsInput.parse(data))
  .handler(({ data, context: { user } }) => forms.updateNotifications(user, data));

export const rotateWebhookSecret = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(({ data, context: { user } }) => forms.rotateWebhookSecret(user, data));

export const getFormSite = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => forms.formIdInput.parse(data))
  .handler(({ data, context: { user } }) => formSite.getFormSite(user, env as never, data.formId));

export const saveFormSite = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => formSite.formSiteInput.parse(data))
  .handler(({ data, context: { user } }) => formSite.saveFormSite(user, env as never, data));
