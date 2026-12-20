// "Import from URL": reads a form someone already has on the web (a
// WordPress/Elementor/Piotnet page, any plain HTML <form>, Google Forms or
// Typeform) and turns it into a draft: the questions with their types,
// required flags and options, the hidden fields, where it sends people after
// submitting, and the closest accent colour and font. Logic and the
// original's integrations aren't copied; `warnings` says what was left out.
//
// The parsing is plain string work, without a DOM, so it runs the same in
// the Worker and in tests.
import { z } from "zod";
import {
  TRACKING_FIELDS,
  definitionSchema,
  newId,
  type FormDefinition,
  cssProblem,
  type FormLayout,
  type FormTheme,
  type Question,
  type QuestionType,
} from "@/lib/form";

export const importInput = z
  .object({
    url: z
      .string()
      .trim()
      .max(2000)
      .refine((value) => safeUrl(value) !== null, "Paste the full link of a public page (https://…)"),
  })
  .strict();

export type Imported = {
  title: string;
  definition: FormDefinition;
  warnings: string[];
  source: "html" | "google_forms" | "typeform";
  /** The page's own rules for its form, as text: what the AI review compares with. */
  sourceCss?: string;
};

export class ImportError extends Error {}

/** A public http(s) address, or null: no credentials, no local or bare-IP hosts. */
export function safeUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local"))
    return null;
  if (/^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  return url;
}

const PAGE_LIMIT = 3_000_000;
const CSS_LIMIT = 400_000;

async function fetchText(url: URL, limit: number, accept: string): Promise<string> {
  const response = await fetch(url.toString(), {
    headers: { accept, "user-agent": "Mozilla/5.0 (compatible; FormBuilderImport/1.0)" },
    redirect: "follow",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new ImportError(`The page answered ${response.status}`);
  const finalUrl = safeUrl(response.url || url.toString());
  if (!finalUrl) throw new ImportError("The page redirected to an address that can't be read");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (text.length > limit) {
      await reader.cancel();
      break;
    }
  }
  return text + decoder.decode();
}

/** Fetches the page (and the stylesheets that style its form) and reads it. */
export async function importFromUrl(raw: string): Promise<Imported> {
  const url = safeUrl(raw);
  if (!url) throw new ImportError("Paste the full link of a public page (https://…)");
  let html: string;
  try {
    html = await fetchText(url, PAGE_LIMIT, "text/html,application/xhtml+xml");
  } catch (cause) {
    if (cause instanceof ImportError) throw cause;
    throw new ImportError("Couldn't open that page. Check the link and that it's public.");
  }
  const sheets = await Promise.all(
    formStylesheets(html, url).map((href) =>
      fetchText(href, CSS_LIMIT, "text/css").catch(() => ""),
    ),
  );
  return parseImport(html, url.toString(), sheets);
}

/** Same-site stylesheets likely to hold the form's and the site's colours. */
export function formStylesheets(html: string, base: URL): URL[] {
  const found: URL[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) continue;
    const href = attr(tag, "href");
    if (!href) continue;
    let url: URL;
    try {
      url = new URL(decodeEntities(href), base);
    } catch {
      continue;
    }
    if (url.hostname !== base.hostname || !safeUrl(url.toString())) continue;
    if (/piotnetforms\/css\/\d|elementor\/css\/post-\d|wpforms|gravity|fluentform|forminator|contact-form-7/i.test(url.pathname))
      found.push(url);
  }
  return found.slice(0, 6);
}

/** Reads a fetched page; `sheets` are the stylesheets from formStylesheets. */
export function parseImport(html: string, url: string, sheets: string[] = []): Imported {
  const portuguese = /<html[^>]*\blang=["']?pt/i.test(html);
  if (html.includes("FB_PUBLIC_LOAD_DATA_")) return fromGoogleForms(html, portuguese);
  if (/typeform\.com/i.test(url) || html.includes("rendererData")) {
    const typeform = fromTypeform(html, portuguese);
    if (typeform) return typeform;
  }
  return fromHtml(html, url, sheets, portuguese);
}

// ---------------------------------------------------------------- HTML forms

type Field = {
  name: string;
  kind: "input" | "select" | "textarea";
  type: string;
  id: string;
  label: string;
  heading: string;
  placeholder: string;
  required: boolean;
  value: string;
  min: string;
  max: string;
  multiple: boolean;
  options: { value: string; label: string }[];
};

/** Link parameters every response keeps anyway. */
const LINK_PARAMS = new Set([...TRACKING_FIELDS, "gclid", "fbclid", "ref"]);

const SYSTEM_FIELDS = new Set([
  "post_id",
  "form_id",
  "remote_ip",
  "redirect",
  "action",
  "submitted_at",
  "submit",
  "queried_id",
  "referer_title",
  "referrer",
  "landing_page",
  "url",
  "page_url",
  "g_recaptcha_response",
  "honeypot",
  "nonce",
]);

function fromHtml(html: string, url: string, sheets: string[], portuguese: boolean): Imported {
  const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)].map((m) => m[0]);
  const scored = forms
    .map((form) => ({ form, fields: readFields(form) }))
    .map((entry) => ({
      ...entry,
      visible: entry.fields.filter((f) => f.type !== "hidden" && f.type !== "submit").length,
    }))
    .sort((a, b) => b.visible - a.visible);
  const best = scored[0];
  if (!best || best.visible === 0)
    throw new ImportError(
      "No form found on that page. If it loads the form with JavaScript, open the form's own link instead.",
    );

  const warnings: string[] = [];
  if (scored.length > 1 && scored[1]!.visible > 0)
    warnings.push(`The page has ${scored.length} forms; imported the one with the most questions.`);

  const questions: Question[] = [];
  const hiddenFields: string[] = [];
  const fieldValues: Record<string, { fixed: boolean; value: string }> = {};
  let redirectUrl = "";
  for (const field of best.fields) {
    if (field.type === "submit" || field.type === "button" || field.type === "reset" || field.type === "image")
      continue;
    if (field.type === "hidden") {
      if (field.name === "redirect" && /^https?:\/\//i.test(field.value)) redirectUrl = field.value;
      const hidden = hiddenName(field.name);
      if (!hidden || SYSTEM_FIELDS.has(hidden) || LINK_PARAMS.has(hidden))
        continue;
      if (hiddenFields.includes(hidden) || hiddenFields.length >= 20) continue;
      hiddenFields.push(hidden);
      // A value written in the page is the same on every submission.
      if (field.value) fieldValues[hidden] = { fixed: true, value: field.value.slice(0, 500) };
      continue;
    }
    if (field.type === "file") {
      warnings.push(`"${field.label || field.name}" asks for a file upload, which forms here don't take yet.`);
      continue;
    }
    if (field.type === "password") continue;
    const question = toQuestion(field);
    if (question) questions.push(question);
  }
  if (!questions.length) throw new ImportError("The form on that page has no questions to copy.");
  if (questions.length > 200) questions.length = 200;

  const title = pageTitle(html) || new URL(url).hostname;
  const theme = readTheme(html, sheets);
  if (!theme.accent && !theme.font) warnings.push("Couldn't find the form's colours or font; it keeps the app's look.");
  return {
    title,
    definition: { ...build(title, questions, hiddenFields, redirectUrl, theme, portuguese, "page"), fieldValues },
    warnings,
    source: "html",
    sourceCss: formRulesText(html, sheets),
  };
}

/** Each field of a form, in order, with radios and checkboxes grouped by name. */
function readFields(form: string): Field[] {
  const body = form
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    // A label wrapped around its control names it: carry the text onto the
    // control and drop the label, so the control is read like any other.
    .replace(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi, (whole, _attrs: string, inner: string) => {
      if (!/<(input|select|textarea)\b/i.test(inner)) return whole;
      const text = textOf(inner.replace(/<select\b[\s\S]*?<\/select>|<textarea\b[\s\S]*?<\/textarea>/gi, ""));
      const named = text.replace(/"/g, "&quot;");
      return inner.replace(/<(input|select|textarea)\b/i, (tag) => `${tag} data-wrap-label="${named}"`);
    });

  const labels = new Map<string, string>();
  for (const m of body.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) {
    const target = attr(`<label ${m[1]}>`, "for");
    if (target) labels.set(target, textOf(m[2]!));
  }

  const fields: Field[] = [];
  const byName = new Map<string, Field>();
  // Text between fields: a label without `for`, a legend or a heading names
  // the next field that has no label of its own.
  let heading = "";
  const token =
    /<label\b([^>]*)>([\s\S]*?)<\/label>|<legend\b[^>]*>([\s\S]*?)<\/legend>|<(input)\b([^>]*)>|<(select)\b([^>]*)>([\s\S]*?)<\/select>|<(textarea)\b([^>]*)>[\s\S]*?<\/textarea>|<(button)\b([^>]*)>/gi;
  for (const m of body.matchAll(token)) {
    if (m[1] !== undefined) {
      const target = attr(`<label ${m[1]}>`, "for");
      if (!target) heading = textOf(m[2]!);
      else if (target && !body.includes(`id="${target}"`) && !body.includes(`id='${target}'`))
        heading = textOf(m[2]!);
      continue;
    }
    if (m[3] !== undefined) {
      heading = textOf(m[3]);
      continue;
    }
    const kind = (m[4] ?? m[6] ?? m[9] ?? m[11])!.toLowerCase() as Field["kind"] | "button";
    const attrs = `<x ${m[5] ?? m[7] ?? m[10] ?? m[12] ?? ""}>`;
    if (kind === "button") {
      const type = (attr(attrs, "type") ?? "submit").toLowerCase();
      if (type === "submit") fields.push(blankField("submit", "submit"));
      continue;
    }
    const type =
      kind === "input" ? (attr(attrs, "type") ?? "text").toLowerCase() : kind === "select" ? "select" : "textarea";
    const name = attr(attrs, "name") ?? "";
    const id = attr(attrs, "id") ?? "";
    const required = /\brequired\b/i.test(attrs.replace(/"[^"]*"|'[^']*'/g, "")) || attr(attrs, "aria-required") === "true";
    const value = decodeEntities(attr(attrs, "value") ?? "");
    const ownLabel =
      (id && labels.get(id)) ||
      decodeEntities(attr(attrs, "data-wrap-label") ?? "") ||
      decodeEntities(attr(attrs, "aria-label") ?? "") ||
      "";

    if ((type === "radio" || type === "checkbox") && name) {
      const optionLabel = ownLabel || value;
      let group = byName.get(name);
      if (!group) {
        group = {
          ...blankField(type, name),
          kind: "input",
          heading: labels.get(`form-field-${hiddenName(name) ?? ""}`) || heading,
          required,
        };
        byName.set(name, group);
        fields.push(group);
        heading = "";
      }
      group.required ||= required;
      group.options.push({ value, label: optionLabel || value });
      continue;
    }
    if (!name && type !== "submit") continue;
    const field: Field = {
      ...blankField(type, name),
      kind: kind as Field["kind"],
      id,
      label: ownLabel,
      heading,
      placeholder: decodeEntities(attr(attrs, "placeholder") ?? ""),
      required,
      value,
      min: attr(attrs, "min") ?? "",
      max: attr(attrs, "max") ?? "",
      multiple: /\bmultiple\b/i.test(attrs.replace(/"[^"]*"|'[^']*'/g, "")),
    };
    if (kind === "select") {
      for (const o of (m[8] ?? "").matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)) {
        const optionValue = decodeEntities(attr(`<o ${o[1]}>`, "value") ?? textOf(o[2]!));
        const optionLabel = textOf(o[2]!);
        if (!optionValue.trim() || /disabled/i.test(o[1]!)) continue;
        field.options.push({ value: optionValue, label: optionLabel || optionValue });
      }
    }
    if (type !== "hidden") heading = "";
    fields.push(field);
  }
  return fields;
}

function blankField(type: string, name: string): Field {
  return {
    name,
    kind: "input",
    type,
    id: "",
    label: "",
    heading: "",
    placeholder: "",
    required: false,
    value: "",
    min: "",
    max: "",
    multiple: false,
    options: [],
  };
}

const PHONE = /whats|telefone|celular|phone|fone|\btel\b|mobile/i;

function toQuestion(field: Field): Question | null {
  const title = cleanTitle(field.label || field.heading || field.placeholder || humanize(field.name));
  if (!title) return null;
  const base = { id: newId(), title, description: "", required: field.required };
  const choices = (options: Field["options"]) =>
    dedupe(options.map((o) => o.label.trim()).filter(Boolean))
      .slice(0, 50)
      .map((label) => ({ id: newId(), label: label.slice(0, 200), points: 0 }));

  let type: QuestionType = "short_text";
  let extra: Partial<Question> = {};
  switch (field.type) {
    case "email":
      type = "email";
      break;
    case "tel":
      type = "phone";
      break;
    case "number":
    case "range":
      type = "number";
      extra = { min: numberOr(field.min), max: numberOr(field.max) };
      break;
    case "date":
    case "datetime-local":
      type = "date";
      break;
    case "textarea":
      type = "long_text";
      break;
    case "select":
      type = field.multiple ? "multiple_choice" : "dropdown";
      extra = { choices: choices(field.options), multiple: field.multiple };
      break;
    case "radio":
      type = "multiple_choice";
      extra = { choices: choices(field.options) };
      break;
    case "checkbox":
      if (field.options.length > 1) {
        type = "multiple_choice";
        extra = { choices: choices(field.options), multiple: true };
      } else {
        type = "yes_no";
        const only = field.options[0]?.label ?? "";
        return {
          ...blank(type),
          ...base,
          title: cleanTitle(field.heading && only ? `${field.heading} ${only}` : only || field.heading || title),
        };
      }
      break;
    default:
      if (PHONE.test(`${field.name} ${title}`)) type = "phone";
      else if (/e-?mail/i.test(field.name)) type = "email";
  }
  if ((type === "multiple_choice" || type === "dropdown") && !extra.choices?.length) type = "short_text";
  return { ...blank(type), ...base, ...extra, type } as Question;
}

function blank(type: QuestionType): Question {
  return {
    id: "",
    type,
    title: "",
    description: "",
    required: false,
    choices: [],
    multiple: false,
    allowOther: false,
    min: null,
    max: null,
    steps: 5,
    scaleStart: 0,
    scaleEnd: 10,
    leftLabel: "",
    rightLabel: "",
    yesPoints: 0,
    noPoints: 0,
  };
}

// ------------------------------------------------------------- Google Forms

const GOOGLE_TYPES: Record<number, QuestionType | null> = {
  0: "short_text",
  1: "long_text",
  2: "multiple_choice",
  3: "dropdown",
  4: "multiple_choice",
  5: "opinion_scale",
  6: "statement",
  9: "date",
  10: "short_text",
};

function fromGoogleForms(html: string, portuguese: boolean): Imported {
  const start = html.indexOf("FB_PUBLIC_LOAD_DATA_");
  const json = balanced(html, html.indexOf("[", start));
  let data: unknown[];
  try {
    data = JSON.parse(json ?? "") as unknown[];
  } catch {
    throw new ImportError("Couldn't read that Google Form. Use its public link (…/viewform).");
  }
  const form = (data[1] ?? []) as unknown[];
  const items = (form[1] ?? []) as unknown[][];
  const title = String(form[8] ?? data[3] ?? "Google Form").trim() || "Google Form";
  const intro = typeof form[0] === "string" ? form[0] : "";
  const warnings: string[] = [];
  const questions: Question[] = [];
  let skipped = 0;
  for (const item of items) {
    const code = Number(item[3]);
    const type = GOOGLE_TYPES[code];
    const itemTitle = cleanTitle(String(item[1] ?? ""));
    if (code === 8) continue; // page break
    if (type === undefined || type === null || !itemTitle) {
      skipped++;
      continue;
    }
    const entry = ((item[4] ?? []) as unknown[][])[0] ?? [];
    const options = ((entry[1] ?? []) as unknown[][])
      .map((o) => String(o?.[0] ?? "").trim())
      .filter(Boolean);
    const base = {
      ...blank(type),
      id: newId(),
      title: itemTitle,
      description: String(item[2] ?? "").slice(0, 1000),
      required: entry[2] === 1 || entry[2] === true,
    };
    if (type === "multiple_choice" || type === "dropdown") {
      if (!options.length) continue;
      questions.push({
        ...base,
        multiple: code === 4,
        allowOther: ((entry[1] ?? []) as unknown[][]).some((o) => o?.[4] === 1),
        choices: dedupe(options)
          .slice(0, 50)
          .map((label) => ({ id: newId(), label: label.slice(0, 200), points: 0 })),
      });
    } else if (type === "opinion_scale") {
      const low = Number(options[0] ?? 1);
      const high = Number(options[options.length - 1] ?? 5);
      const labels = (entry[3] ?? []) as unknown[];
      questions.push({
        ...base,
        scaleStart: low === 0 ? 0 : 1,
        scaleEnd: Math.min(10, Math.max(5, high)),
        leftLabel: String(labels[0] ?? "").slice(0, 60),
        rightLabel: String(labels[1] ?? "").slice(0, 60),
      });
    } else if (type === "short_text" && PHONE.test(itemTitle)) {
      questions.push({ ...base, type: "phone" });
    } else if (type === "short_text" && /e-?mail/i.test(itemTitle)) {
      questions.push({ ...base, type: "email" });
    } else {
      questions.push(base);
    }
  }
  if (skipped) warnings.push(`${skipped} item(s) (grids, files, images or videos) aren't supported and were left out.`);
  if (!questions.length) throw new ImportError("That Google Form has no questions to copy.");
  const accent = html.match(/--gm3-sys-color-primary:\s*(#[0-9a-f]{3,6})/i)?.[1] ?? metaThemeColor(html);
  const theme: FormTheme = { accent: hex(accent) ?? "", font: "", css: "" };
  const definition = build(title, questions, [], "", theme, portuguese, "page");
  // A Google Form shows its title and description above the questions.
  definition.welcome.enabled = true;
  definition.welcome.body = intro.slice(0, 2000);
  return { title, definition, warnings, source: "google_forms" };
}

// ----------------------------------------------------------------- Typeform

const TYPEFORM_TYPES: Record<string, QuestionType> = {
  short_text: "short_text",
  long_text: "long_text",
  email: "email",
  phone_number: "phone",
  number: "number",
  date: "date",
  multiple_choice: "multiple_choice",
  picture_choice: "multiple_choice",
  dropdown: "dropdown",
  yes_no: "yes_no",
  legal: "yes_no",
  rating: "rating",
  opinion_scale: "opinion_scale",
  nps: "opinion_scale",
  statement: "statement",
  website: "short_text",
};

function fromTypeform(html: string, portuguese: boolean): Imported | null {
  const at = html.indexOf("rendererData");
  if (at < 0) return null;
  let data: { form?: TypeformForm };
  try {
    data = JSON.parse(balanced(html, html.indexOf("{", at)) ?? "") as { form?: TypeformForm };
  } catch {
    return null;
  }
  const form = data.form;
  if (!form?.fields?.length) return null;
  const warnings: string[] = [];
  const questions: Question[] = [];
  let skipped = 0;
  const visit = (fields: TypeformField[]) => {
    for (const field of fields) {
      if (field.type === "group" && field.properties?.fields) {
        visit(field.properties.fields);
        continue;
      }
      const type = TYPEFORM_TYPES[field.type ?? ""];
      const title = cleanTitle(stripRecall(field.title ?? ""));
      if (!type || !title) {
        skipped++;
        continue;
      }
      const base = {
        ...blank(type),
        id: newId(),
        title,
        description: stripRecall(field.properties?.description ?? "").slice(0, 1000),
        required: Boolean(field.validations?.required),
      };
      if (type === "multiple_choice" || type === "dropdown") {
        const labels = (field.properties?.choices ?? []).map((c) => (c.label ?? "").trim()).filter(Boolean);
        if (!labels.length) continue;
        questions.push({
          ...base,
          multiple: Boolean(field.properties?.allow_multiple_selection),
          allowOther: Boolean(field.properties?.allow_other_choice),
          choices: dedupe(labels)
            .slice(0, 50)
            .map((label) => ({ id: newId(), label: label.slice(0, 200), points: 0 })),
        });
      } else if (type === "rating") {
        questions.push({ ...base, steps: Math.min(10, Math.max(3, field.properties?.steps ?? 5)) });
      } else if (type === "opinion_scale") {
        const labels = field.properties?.labels ?? {};
        questions.push({
          ...base,
          scaleStart: field.properties?.start_at_one ? 1 : 0,
          scaleEnd: Math.min(10, Math.max(5, (field.properties?.steps ?? 11) - (field.properties?.start_at_one ? 0 : 1))),
          leftLabel: (labels.left ?? "").slice(0, 60),
          rightLabel: (labels.right ?? "").slice(0, 60),
        });
      } else {
        questions.push(base);
      }
    }
  };
  visit(form.fields);
  if (skipped) warnings.push(`${skipped} question(s) of a kind not supported here were left out.`);
  if (form.logic?.length) warnings.push("The original's logic jumps weren't copied; add them in Build.");
  if (!questions.length) return null;
  const title = (form.title ?? "Typeform").trim() || "Typeform";
  const colors = form.theme?.colors ?? {};
  const theme: FormTheme = {
    accent: hex(colors.button ?? colors.answer ?? "") ?? "",
    font: cleanFont(form.theme?.font ?? ""),
    css: "",
  };
  const hidden = (form.hidden ?? [])
    .map((name) => hiddenName(name))
    .filter((name): name is string => !!name && !LINK_PARAMS.has(name))
    .slice(0, 20);
  const redirect = form.thankyou_screens?.find((s) => s.properties?.redirect_url)?.properties?.redirect_url ?? "";
  const definition = build(title, questions, hidden, /^https?:\/\//.test(redirect) ? redirect : "", theme, portuguese);
  const welcome = form.welcome_screens?.[0];
  if (welcome?.title) definition.welcome.title = stripRecall(welcome.title).slice(0, 500);
  if (welcome?.properties?.description)
    definition.welcome.body = stripRecall(welcome.properties.description).slice(0, 2000);
  if (welcome?.properties?.button_text)
    definition.welcome.buttonLabel = welcome.properties.button_text.slice(0, 40);
  return { title, definition, warnings, source: "typeform" };
}

type TypeformField = {
  title?: string;
  type?: string;
  validations?: { required?: boolean };
  properties?: {
    description?: string;
    choices?: { label?: string }[];
    allow_multiple_selection?: boolean;
    allow_other_choice?: boolean;
    steps?: number;
    start_at_one?: boolean;
    labels?: { left?: string; right?: string };
    fields?: TypeformField[];
  };
};
type TypeformForm = {
  title?: string;
  fields?: TypeformField[];
  hidden?: string[];
  logic?: unknown[];
  theme?: { font?: string; colors?: { button?: string; answer?: string } };
  welcome_screens?: { title?: string; properties?: { description?: string; button_text?: string } }[];
  thankyou_screens?: { properties?: { redirect_url?: string } }[];
};

// -------------------------------------------------------------- the draft

function build(
  title: string,
  questions: Question[],
  hiddenFields: string[],
  redirectUrl: string,
  theme: FormTheme,
  portuguese: boolean,
  layout: FormLayout = "steps",
): FormDefinition {
  return definitionSchema.parse({
    layout,
    welcome: {
      // A page form opens on its questions, like the original.
      enabled: layout === "steps",
      title: title.slice(0, 500),
      body: "",
      buttonLabel: portuguese ? "Começar" : "Start",
    },
    questions,
    rules: {},
    endings: [
      {
        id: newId(),
        title: portuguese ? "Obrigado! Recebemos suas respostas." : "Thanks for your answers",
        body: "",
        redirectUrl: redirectUrl.slice(0, 2000),
      },
    ],
    hiddenFields,
    theme,
  });
}

// ------------------------------------------------------------------ style

/** The accent colour and font closest to the form's own. */
function pageCss(html: string, sheets: string[]): string {
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!).join("\n");
  // Linked sheets come first and inline styles last, as the page applies them.
  return [...sheets, inline].join("\n");
}

/** The page's rules for its form's parts, as plain text (at most 12,000 characters). */
export function formRulesText(html: string, sheets: string[]): string {
  let out = "";
  const css = pageCss(html, sheets);
  for (const rule of topLevelRules(css)) {
    if (!FORM_SELECTOR.test(rule.selector) || /::|:active|:disabled/i.test(rule.selector)) continue;
    if (!PARTS.some((p) => p.role.test(rule.selector))) continue;
    const line = `${rule.selector.replace(/\s+/g, " ").trim()} { ${rule.body.replace(/\s+/g, " ").trim()} }\n`;
    if (out.length + line.length > 12000) break;
    out += line;
  }
  // The site's variables those rules use, so they can be written as values.
  const values: string[] = [];
  for (const name of new Set(out.match(/var\(\s*(--[\w-]+)/g)?.map((v) => v.replace(/var\(\s*/, "")) ?? [])) {
    const value = css.match(new RegExp(`${name.replace(/[-]/g, "\\-")}\\s*:\\s*([^;}]+)`))?.[1]?.trim();
    if (value && values.length < 30) values.push(`${name}: ${value.slice(0, 100)}`);
  }
  return values.length ? `${out}\nVariables: ${values.join("; ")}\n` : out;
}

export function readTheme(html: string, sheets: string[]): FormTheme {
  const css = pageCss(html, sheets);
  const rules = topLevelRules(css);

  let accent = "";
  let font = "";
  for (const rule of rules) {
    if (!/button|submit|btn/i.test(rule.selector) || /:hover|:focus|:active|:disabled/i.test(rule.selector)) continue;
    if (!/form/i.test(rule.selector)) continue;
    const background = rule.body.match(/background(?:-color)?\s*:\s*(#[0-9a-f]{3,8})\b/i)?.[1];
    const colour = background ? hex(background) : null;
    if (colour && !isNeutral(colour)) accent = colour;
    const family = cleanFont(rule.body.match(/font-family\s*:\s*([^;]+)/i)?.[1] ?? "");
    if (family) font = family;
  }
  if (!accent) {
    const global = (name: string) =>
      hex(css.match(new RegExp(`--e-global-color-${name}\\s*:\\s*(#[0-9a-f]{3,8})`, "i"))?.[1] ?? "");
    accent = global("accent") ?? global("primary") ?? hex(metaThemeColor(html)) ?? "";
    if (accent && isNeutral(accent)) accent = "";
  }
  if (!font) {
    font =
      cleanFont(css.match(/--e-global-typography-primary-font-family\s*:\s*([^;}]+)/i)?.[1] ?? "") ||
      googleFont(html) ||
      cleanFont(css.match(/\bbody\s*\{[^}]*font-family\s*:\s*([^;}]+)/i)?.[1] ?? "");
  }
  return { accent, font, css: formCss(rules) };
}

/**
 * The plain `selector { body }` rules at the top of a sheet. Rules inside
 * @media, @supports and the like are left out: they are the phone or print
 * versions, and would override the page's own look.
 */
export function topLevelRules(css: string): { selector: string; body: string }[] {
  const rules: { selector: string; body: string }[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let start = 0;
  let selector = "";
  let skipping = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === "{") {
      if (depth === 0) {
        selector = clean.slice(start, i).trim();
        skipping = selector.startsWith("@");
        start = i + 1;
      }
      depth++;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        if (!skipping) rules.push({ selector: selector.replace(/^[;\s]+/, ""), body: clean.slice(start, i) });
        start = i + 1;
        skipping = false;
      }
    } else if (ch === ";" && depth === 0) {
      start = i + 1; // @charset, @import
    }
  }
  return rules;
}

// A shorthand replaces the longhands set before it.
const LONGHANDS: Record<string, string[]> = {
  background: ["background-color"],
  border: ["border-color", "border-width", "border-style"],
  padding: [],
  outline: [],
};

// The original form's own rules, mapped onto the Form Builder's parts: the
// fields, the labels (question titles), the choices and the submit button.
const FORM_SELECTOR = /form|field|piotnet|elementor|wpforms|gform/i;
const PARTS: { role: RegExp; not?: RegExp; target: string }[] = [
  { role: /:checked/i, target: '[data-fb="choice"][aria-pressed="true"]' },
  { role: /option|radio|checkbox/i, target: '[data-fb="choice"]' },
  { role: /button|submit|btn/i, target: '[data-fb="submit"]' },
  { role: /label/i, target: '[data-fb="label"]' },
  {
    role: /field-textual|elementor-field\b|wpforms-field-large|\binput\b|textarea|\bselect\b/i,
    not: /label|option|button|submit/i,
    target: '[data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"]',
  },
];
const KEPT = new Set([
  "color", "background", "background-color", "border", "border-color", "border-width", "border-style",
  "border-radius", "font-family", "font-weight", "font-size", "letter-spacing", "text-transform",
  "padding", "min-height", "outline", "outline-offset", "box-shadow",
]);
const STATES = [":hover", ":focus"] as const;

function formCss(rules: { selector: string; body: string }[]): string {
  const out = new Map<string, Map<string, string>>();
  for (const rule of rules) {
    if (!FORM_SELECTOR.test(rule.selector)) continue;
    if (/::|:active|:disabled|:not\(/i.test(rule.selector)) continue;
    // An icon, spinner or image inside the button or field is not the part itself.
    if (/(icon|spinner|loader|svg|img)[\w-]*\s*(,|$)/i.test(rule.selector)) continue;
    const part = PARTS.find((p) => p.role.test(rule.selector) && !p.not?.test(rule.selector));
    if (!part) continue;
    const state = STATES.find((st) => rule.selector.includes(st)) ?? "";
    if (state && part.target.includes("aria-pressed")) continue;
    const target = part.target
      .split(", ")
      .map((t) => t + state)
      .join(", ");
    const props = out.get(target) ?? new Map<string, string>();
    for (const declaration of rule.body.split(";")) {
      const at = declaration.indexOf(":");
      if (at < 0) continue;
      const name = declaration.slice(0, at).trim().toLowerCase();
      const value = declaration.slice(at + 1).trim();
      if (!KEPT.has(name) || !value || /url\(|expression|var\(/i.test(value) || value.length > 200) continue;
      if (/^(inherit|initial|unset|revert)(\s*!important)?$/i.test(value)) continue;
      for (const longhand of LONGHANDS[name] ?? []) props.delete(longhand);
      // Set again at its place in the cascade: the last one wins.
      props.delete(name);
      props.set(name, value);
    }
    if (props.size) out.set(target, props);
  }
  // A hover or focus rule only says what changes.
  for (const [target, props] of out) {
    const state = STATES.find((st) => target.endsWith(st));
    if (!state) continue;
    const base = out.get(target.split(", ").map((t) => t.slice(0, -state.length)).join(", "));
    for (const [name, value] of props) if (base?.get(name) === value) props.delete(name);
    if (!props.size) out.delete(target);
  }
  const css = [...out]
    .map(([target, props]) => `${target} {\n${[...props].map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`)
    .join("\n");
  return cssProblem(css) === null ? css.slice(0, 20000) : "";
}

function googleFont(html: string): string {
  const href = html.match(/fonts\.googleapis\.com\/css2?\?family=([^"'&\s]+)/i)?.[1];
  if (!href) return "";
  return cleanFont(decodeURIComponent(decodeEntities(href)).split(/[:|]/)[0]!.replace(/\+/g, " "));
}

const GENERIC_FONTS = /^(inherit|initial|unset|sans-serif|serif|monospace|system-ui|-apple-system|var\(.*)$/i;

/** The first family of a font-family value, if it's a real font name. */
export function cleanFont(value: string): string {
  const first = value.replace(/!important/i, "").split(",")[0]!.trim().replace(/^["']|["']$/g, "").trim();
  if (!first || GENERIC_FONTS.test(first) || !/^[A-Za-z0-9 ]{1,40}$/.test(first)) return "";
  return first;
}

function metaThemeColor(html: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? [])
    if (/name=["']?theme-color/i.test(tag)) return attr(tag, "content") ?? "";
  return "";
}

/** #rgb or #rrggbb(aa) as lowercase #rrggbb. */
export function hex(value: string): string | null {
  const m = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let digits = m[1]!.toLowerCase();
  if (digits.length === 3) digits = [...digits].map((d) => d + d).join("");
  return `#${digits.slice(0, 6)}`;
}

function isNeutral(colour: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return Math.max(r!, g!, b!) - Math.min(r!, g!, b!) < 16;
}

// ---------------------------------------------------------------- helpers

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

function textOf(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#")
      return String.fromCodePoint(code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function pageTitle(html: string): string {
  const og = (html.match(/<meta\b[^>]*>/gi) ?? []).find((tag) => /property=["']?og:title/i.test(tag));
  const raw = (og && attr(og, "content")) || textOf(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  return decodeEntities(raw).replace(/\s+/g, " ").trim().slice(0, 200);
}

/** `form_fields[origem]` → `origem`, as a valid hidden-field name, or null. */
export function hiddenName(name: string): string | null {
  const inner = name.match(/\[([^\]]+)\]$/)?.[1] ?? name;
  const clean = inner
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 32);
  return clean || null;
}

function humanize(name: string): string {
  const inner = hiddenName(name) ?? "";
  return inner ? inner[0]!.toUpperCase() + inner.slice(1).replace(/_/g, " ") : "";
}

/** Drops "1. " numbering (the form numbers questions itself) and a trailing "*". */
function cleanTitle(title: string): string {
  return title
    .replace(/^\s*\d{1,2}\s*[.)-]\s+/, "")
    .replace(/\s*\*\s*$/, "")
    .trim()
    .slice(0, 500);
}

function stripRecall(text: string): string {
  return text.replace(/\{\{[^}]*\}\}/g, "…").replace(/\*+/g, "").trim();
}

function numberOr(value: string): number | null {
  if (value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dedupe(values: string[]): string[] {
  return [...new Set(values)];
}

/** The JSON array or object starting at `start`, by bracket depth. */
function balanced(text: string, start: number): string | null {
  if (start < 0) return null;
  const open = text[start];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}
