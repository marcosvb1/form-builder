// The app's tools for AI clients, served by the Gateway at /mcp with the
// signed-in user. They use the same scoped services as the pages.
import { env } from "cloudflare:workers";
import { ToolError, defineTools } from "@every-app/sdk/server";
import { z } from "zod";
import { brandForHost } from "@/lib/brands";
import { definitionSchema } from "@/lib/form";
import { brandFilterInput, brandInput } from "@/server/base/brands";
import { formFor } from "@/server/access";
import * as cssReview from "@/server/cssReview";
import * as forms from "@/server/forms";
import * as formSite from "@/server/formSite";
import * as importer from "@/server/importer";
import * as results from "@/server/results";

export const tools = defineTools({
  list_forms: {
    description:
      "List the user's forms with their status, company (brandId: a company label that doesn't change access) and response counts. Pass brand (a company id) to list one company's forms, or none for forms without one.",
    risk: "read",
    input: z.object({ brand: brandFilterInput }).strict(),
    handler: (input, { user }) => forms.listForms(user, { all: false, brand: input.brand }),
  },
  create_form: {
    description:
      "Create a form from a full definition (welcome, questions, rules, endings, hiddenFields, fieldValues: {name: {fixed, value}} for a hidden field's fixed value or default, theme: {accent #rrggbb, font, css: rules scoped to the form, on [data-fb=label|choice|submit] and [data-slot=input|textarea|select-trigger]}, layout: steps (one question per screen, default) or page (all on one page)), owned by the user. Question types: short_text, long_text, email, phone, number, date, multiple_choice, dropdown, yes_no, rating, opinion_scale, statement; ids are 4-24 lowercase letters and digits. It starts as a draft unless open is true. Returns the form id and its public link path.",
    risk: "write",
    input: z
      .object({
        title: z.string().trim().min(1).max(200),
        definition: definitionSchema,
        open: z.boolean().default(false),
        brand: brandInput,
      })
      .strict(),
    handler: async (input, { user }) => {
      const { id } = await forms.createForm(
        user,
        input.title,
        input.definition,
        input.brand ?? null,
      );
      if (input.open)
        await forms.updateSettings(user, {
          formId: id,
          status: "open",
          closesAt: null,
          responseLimit: null,
          onePerBrowser: false,
        });
      const created = await forms.getForm(user, { formId: id });
      return { id, status: created.status, link: `/f/${created.slug}` };
    },
  },
  import_form: {
    description:
      "Copy a form from a public web page into a new draft owned by the user: a WordPress/Elementor/Piotnet or any HTML <form>, a Google Form (…/viewform) or a Typeform link. It copies the questions, types, required flags, options, hidden fields, the redirect after submitting, the closest accent colour and font, the form's CSS (fields, labels, choices, button) and a single-page layout for web forms. The CSS is then reviewed by the workspace's AI model against the site's own rules and linted; warnings carry its notes. Logic and integrations aren't copied; warnings says what was left out. The company (brandId) is set from the page's domain when it belongs to one of the companies. Returns the new form's id, brandId, link and warnings.",
    risk: "write",
    input: importer.importInput,
    handler: async (input, { user }) => {
      let imported: importer.Imported;
      try {
        imported = await cssReview.reviewImported(env, await importer.importFromUrl(input.url), input.url);
      } catch (cause) {
        if (cause instanceof importer.ImportError) throw new ToolError(cause.message);
        throw cause;
      }
      const brand = brandForHost(input.url)?.id ?? null;
      const { id } = await forms.createForm(user, imported.title, imported.definition, brand);
      const created = await forms.getForm(user, { formId: id });
      return {
        id,
        title: imported.title,
        brandId: brand,
        status: created.status,
        link: `/f/${created.slug}`,
        questions: imported.definition.questions.map((q) => ({ type: q.type, title: q.title, required: q.required })),
        theme: imported.definition.theme,
        warnings: imported.warnings,
      };
    },
  },
  form_results: {
    description:
      "Summarize one form's results: visitors, starts and sources from OpenAnalytics, submissions, completion rate and per-question answers. Call list_forms first for the id.",
    risk: "read",
    input: forms.formIdInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "read")))
        throw new ToolError("No form with that id");
      return results.summary(user, input, env as never);
    },
  },
  get_form_analytics_site: {
    description:
      "Which OpenAnalytics site a form counts its visits, form_start and form_submit in (siteId null = the organization's default), and the sites it can pick. Call list_forms first for the id.",
    risk: "read",
    input: forms.formIdInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "read"))) throw new ToolError("No form with that id");
      return formSite.getFormSite(user, env as never, input.formId);
    },
  },
  update_form_analytics_site: {
    description:
      "Make a form count in another OpenAnalytics site, such as its brand's (siteId from get_form_analytics_site), or null for the organization's default. Only the form's owner. The site must allow the Form Builder's domain.",
    risk: "write",
    input: formSite.formSiteInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "write"))) throw new ToolError("No form with that id you can change");
      try {
        return await formSite.saveFormSite(user, env as never, input);
      } catch (cause) {
        throw new ToolError(cause instanceof Error ? cause.message : "Couldn't save");
      }
    },
  },
  update_form_brand: {
    description:
      "Set the company (brand id) of one of the user's own forms (a label for filtering and grouping; it doesn't change who sees the form), or null to clear it. Call list_forms first for the id.",
    risk: "write",
    input: forms.brandUpdateInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "write"))) throw new ToolError("No form with that id you can change");
      return forms.updateBrand(user, input);
    },
  },
  delete_form: {
    description:
      "Delete one of the user's own forms with all its responses. This can't be undone: confirm with the person first. Call list_forms first for the id.",
    risk: "write",
    input: forms.formIdInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "write"))) throw new ToolError("No form with that id you can delete");
      await forms.deleteForm(user, input);
      return { deleted: input.formId };
    },
  },
});
