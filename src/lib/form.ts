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
 * Tracking fields every form keeps without setup: the campaign tags and
 * click ids of the link, and where the respondent came from. They are saved
 * with each response and go on to the Data Connector (and the CRM) like the
 * form's own hidden fields.
 */
export const TRACKING_FIELDS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "ref",
  "referrer",
  "landing_page",
] as const;
/** Read from the page, not the link. */
export const PAGE_TRACKING_FIELDS = ["referrer", "landing_page"] as const;

/** The tracking fields, then the form's own hidden fields. */
export function responseFields(definition: { hiddenFields: string[] }): string[] {
  const own = definition.hiddenFields.filter((name) => !(TRACKING_FIELDS as readonly string[]).includes(name));
  return [...TRACKING_FIELDS, ...own];
}

export const hiddenFieldName = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/, "Lowercase letters, digits and _");

export const fieldValueSchema = z.object({
  fixed: z.boolean().default(false),
  value: z.string().max(500).default(""),
});
export type FieldValue = z.infer<typeof fieldValueSchema>;

/**
 * What a response keeps for each tracking and hidden field: a fixed value
 * always wins over the link; otherwise the link's value, or the default.
 */
export function hiddenValues(
  definition: { hiddenFields: string[]; fieldValues?: Record<string, FieldValue> },
  fromLink: Record<string, string | undefined>,
): Record<string, string> {
  const own = new Set(definition.hiddenFields);
  const values: Record<string, string> = {};
  for (const name of responseFields(definition)) {
    const setting = own.has(name) ? definition.fieldValues?.[name] : undefined;
    const value = setting?.fixed ? setting.value : fromLink[name] || setting?.value || "";
    if (value) values[name] = value.slice(0, 500);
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

/** The look of the form's public page; empty values keep the app's own. */
export const themeSchema = z.object({
  accent: z.union([z.literal(""), hexColor]).default(""),
  font: fontName.default(""),
});
export type FormTheme = z.infer<typeof themeSchema>;
const NO_THEME: FormTheme = { accent: "", font: "" };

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
