import { z } from "zod";

// The whole form a respondent walks through is one JSON document on the
// form's row: saving it is a single statement, duplicating it is a copy.

export const QUESTION_TYPES = [
  "short_text",
  "long_text",
  "email",
  "phone",
  "number",
  "date",
  "multiple_choice",
  "dropdown",
  "yes_no",
  "rating",
  "opinion_scale",
  "statement",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  short_text: "Short text",
  long_text: "Long text",
  email: "Email",
  phone: "Phone / WhatsApp",
  number: "Number",
  date: "Date",
  multiple_choice: "Multiple choice",
  dropdown: "Dropdown",
  yes_no: "Yes / No",
  rating: "Rating",
  opinion_scale: "Opinion scale",
  statement: "Statement",
};

const id = z.string().regex(/^[a-z0-9]{4,24}$/);
const text = (max: number) => z.string().max(max);
const httpUrl = z
  .string()
  .max(2000)
  .refine((value) => /^https?:\/\/[^\s]+$/i.test(value), "Use an http(s) address");

const choiceSchema = z.object({
  id,
  label: z.string().trim().min(1).max(200),
  points: z.number().int().min(-1000).max(1000).default(0),
});
export type Choice = z.infer<typeof choiceSchema>;

export const questionSchema = z.object({
  id,
  type: z.enum(QUESTION_TYPES),
  title: z.string().trim().min(1, "Give the question a title").max(500),
  description: text(1000).default(""),
  required: z.boolean().default(false),
  choices: z.array(choiceSchema).max(50).default([]),
  multiple: z.boolean().default(false),
  allowOther: z.boolean().default(false),
  min: z.number().nullable().default(null),
  max: z.number().nullable().default(null),
  steps: z.number().int().min(3).max(10).default(5),
  scaleStart: z.number().int().min(0).max(1).default(0),
  scaleEnd: z.number().int().min(5).max(10).default(10),
  leftLabel: text(60).default(""),
  rightLabel: text(60).default(""),
  yesPoints: z.number().int().min(-1000).max(1000).default(0),
  noPoints: z.number().int().min(-1000).max(1000).default(0),
});
export type Question = z.infer<typeof questionSchema>;

export const OPERATORS = [
  "equals",
  "not_equals",
  "contains",
  "greater_than",
  "less_than",
  "is_answered",
] as const;
export type Operator = (typeof OPERATORS)[number];
export const OPERATOR_LABELS: Record<Operator, string> = {
  equals: "is",
  not_equals: "is not",
  contains: "contains",
  greater_than: "is greater than",
  less_than: "is less than",
  is_answered: "is answered",
};

export const conditionSchema = z.object({
  questionId: id,
  operator: z.enum(OPERATORS),
  value: text(500).default(""),
});
export type Condition = z.infer<typeof conditionSchema>;

/** `q:<id>` or `e:<id>`; empty for none. */
export const ruleSchema = z.object({
  id,
  join: z.enum(["all", "any"]).default("all"),
  conditions: z.array(conditionSchema).min(1).max(10),
  jumpTo: z.string().max(40).default(""),
  addPoints: z.number().int().min(-1000).max(1000).default(0),
});
export type Rule = z.infer<typeof ruleSchema>;

export const endingSchema = z.object({
  id,
  title: z.string().trim().min(1, "Give the ending a title").max(500),
  body: text(2000).default(""),
  redirectUrl: z.union([z.literal(""), httpUrl]).default(""),
  minScore: z.number().int().nullable().default(null),
  maxScore: z.number().int().nullable().default(null),
});
export type Ending = z.infer<typeof endingSchema>;

/**
 * What every response keeps without setup, besides the form's own fields:
 * the page's address without its query (`url`) and every parameter of the
 * link (utm_*, gclid, fbclid, lc_link…), each under its own name. The rest
 * of the visit (referrer, device, place) is OpenAnalytics' to measure.
 */
const URL_FIELD = "url";
/** Link parameters shown as examples and suggested in Recall. */
export const TRACKING_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
const PARAM_NAME = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_PARAMS = 40;

/** The url field, the UTMs, then the form's own hidden fields: for Recall. */
export function responseFields(definition: { hiddenFields: string[] }): string[] {
  const known: string[] = [URL_FIELD, ...TRACKING_FIELDS];
  return [...known, ...definition.hiddenFields.filter((name) => !known.includes(name))];
}

export const hiddenFieldName = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/, "Lowercase letters, digits and _");

const fieldValueSchema = z.object({
  fixed: z.boolean().default(false),
  value: z.string().max(500).default(""),
});
export type FieldValue = z.infer<typeof fieldValueSchema>;

/**
 * What a response keeps: every link parameter (lowercased names, at most 40),
 * `url`, and the form's own hidden fields, where a fixed value always wins
 * over the link and a default fills in when the link has none.
 */
export function hiddenValues(
  definition: { hiddenFields: string[]; fieldValues?: Record<string, FieldValue> },
  fromLink: Record<string, string | undefined>,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [raw, value] of Object.entries(fromLink)) {
    const name = raw.toLowerCase();
    if (!value || !PARAM_NAME.test(name) || name in values) continue;
    if (Object.keys(values).length >= MAX_PARAMS) break;
    values[name] = String(value).slice(0, 500);
  }
  for (const name of definition.hiddenFields) {
    const setting = definition.fieldValues?.[name];
    const value = setting?.fixed ? setting.value : values[name] || setting?.value || "";
    if (value) values[name] = value.slice(0, 500);
    else delete values[name];
  }
  return values;
}

/** A colour as #rrggbb. */
export const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a colour like #5b3fd9");
/** A font family name, loaded from Google Fonts on the form's page. */
export const fontName = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9 ]{0,40}$/, "Letters, digits and spaces only");

/** What custom CSS may not hold: other sheets, scripts, or a way out of its scope. */
export function cssProblem(css: string): string | null {
  if (/@import|<\/|expression\s*\(|javascript:|behavior\s*:/i.test(css)) return "CSS can't import, run scripts or close the style tag";
  for (const m of css.matchAll(/url\(\s*["']?([^"')\s]*)/gi))
    if (!/^(https:|data:image\/)/i.test(m[1]!)) return "url() may only point to https: or data:image";
  let depth = 0;
  for (const ch of css) {
    if (ch === "{") depth++;
    if (ch === "}" && --depth < 0) return "Unbalanced braces";
  }
  return depth === 0 ? null : "Unbalanced braces";
}

const cssText = z
  .string()
  .max(20000)
  .superRefine((css, issue) => {
    const problem = cssProblem(css);
    if (problem) issue.addIssue({ code: "custom", message: problem });
  });

/** The look of the form's public page; empty values keep the app's own. */
export const themeSchema = z.object({
  accent: z.union([z.literal(""), hexColor]).default(""),
  font: fontName.default(""),
  /** Rules applied inside the form only (nested under its wrapper). */
  css: cssText.default(""),
});
export type FormTheme = z.infer<typeof themeSchema>;
const NO_THEME: FormTheme = { accent: "", font: "", css: "" };

/** One question per screen (steps) or every question on one page. */
export const LAYOUTS = ["steps", "page"] as const;
export type FormLayout = (typeof LAYOUTS)[number];

export const definitionSchema = z
  .object({
    welcome: z.object({
      enabled: z.boolean().default(true),
      title: text(500).default(""),
      body: text(2000).default(""),
      buttonLabel: text(40).default("Start"),
    }),
    questions: z.array(questionSchema).max(200),
    rules: z.record(z.string(), z.array(ruleSchema).max(20)).default({}),
    endings: z.array(endingSchema).min(1).max(20),
    hiddenFields: z.array(hiddenFieldName).max(20).default([]),
    /** Per hidden field: a fixed value, or the default when the link has none. */
    fieldValues: z.record(z.string(), fieldValueSchema).default({}),
    theme: themeSchema.default(NO_THEME),
    layout: z.enum(LAYOUTS).default("steps"),
  })
  .superRefine((definition, issue) => {
    const ids = new Set<string>();
    for (const item of [...definition.questions, ...definition.endings]) {
      if (ids.has(item.id)) issue.addIssue({ code: "custom", message: "Duplicate id" });
      ids.add(item.id);
    }
    const position = new Map(definition.questions.map((q, i) => [q.id, i]));
    const endingIds = new Set(definition.endings.map((e) => e.id));
    for (const [questionId, rules] of Object.entries(definition.rules)) {
      const at = position.get(questionId);
      if (at === undefined) {
        issue.addIssue({ code: "custom", message: "Logic for a missing question" });
        continue;
      }
      for (const rule of rules) {
        for (const condition of rule.conditions) {
          const source = position.get(condition.questionId);
          if (source === undefined || source > at)
            issue.addIssue({
              code: "custom",
              message: "Conditions can only use this or earlier questions",
            });
        }
        if (rule.jumpTo.startsWith("q:")) {
          const target = position.get(rule.jumpTo.slice(2));
          if (target === undefined || target <= at)
            issue.addIssue({ code: "custom", message: "Jump only to a later question" });
        } else if (rule.jumpTo.startsWith("e:")) {
          if (!endingIds.has(rule.jumpTo.slice(2)))
            issue.addIssue({ code: "custom", message: "Jump to a missing ending" });
        } else if (rule.jumpTo !== "") {
          issue.addIssue({ code: "custom", message: "Unknown jump target" });
        }
      }
    }
  });
export type FormDefinition = z.infer<typeof definitionSchema>;

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function blankQuestion(type: QuestionType): Question {
  return questionSchema.parse({
    id: newId(),
    type,
    title: "Untitled question",
    choices:
      type === "multiple_choice" || type === "dropdown"
        ? [
            { id: newId(), label: "Option 1" },
            { id: newId(), label: "Option 2" },
          ]
        : [],
  });
}

export function blankEnding(title = "Thanks for your answers"): Ending {
  return endingSchema.parse({ id: newId(), title });
}

export function blankDefinition(title: string): FormDefinition {
  return definitionSchema.parse({
    welcome: { enabled: true, title, body: "", buttonLabel: "Start" },
    questions: [],
    rules: {},
    endings: [blankEnding()],
    hiddenFields: [],
    fieldValues: {},
    theme: NO_THEME,
  });
}

/** An answer as stored: text, a number, a list of choice labels, or yes/no. */
export type AnswerValue = string | number | boolean | string[];
export type Answers = Record<string, AnswerValue>;
