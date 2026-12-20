import type {
  AnswerValue,
  Answers,
  Condition,
  Ending,
  FormDefinition,
  Question,
  Rule,
} from "./form";

// One evaluator for the respondent's screen, the builder's preview and the
// server's check of a submission, so the three never disagree.

function isAnswered(value: AnswerValue | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function asNumber(value: AnswerValue | undefined): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

function asText(value: AnswerValue | undefined): string[] {
  if (value === undefined) return [];
  if (Array.isArray(value)) return value.map((v) => v.toLowerCase());
  if (typeof value === "boolean") return [value ? "yes" : "no"];
  return [String(value).toLowerCase()];
}

function conditionMet(condition: Condition, answers: Answers): boolean {
  const answer = answers[condition.questionId];
  const expected = condition.value.trim().toLowerCase();
  switch (condition.operator) {
    case "is_answered":
      return isAnswered(answer);
    case "equals":
      return isAnswered(answer) && equals(answer!, expected);
    case "not_equals":
      return !isAnswered(answer) || !equals(answer!, expected);
    case "contains":
      return asText(answer).some((text) => text.includes(expected));
    case "greater_than": {
      const a = asNumber(answer);
      const b = Number(condition.value);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case "less_than": {
      const a = asNumber(answer);
      const b = Number(condition.value);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
  }
}

function equals(answer: AnswerValue, expected: string): boolean {
  if (typeof answer === "number") return answer === Number(expected);
  return asText(answer).includes(expected);
}

function ruleMatches(rule: Rule, answers: Answers): boolean {
  const results = rule.conditions.map((c) => conditionMet(c, answers));
  return rule.join === "all" ? results.every(Boolean) : results.some(Boolean);
}

export type Step =
  | { kind: "question"; index: number }
  | { kind: "ending"; endingId: string | null };

/** Where a respondent goes after the question at `index`. */
export function nextStep(
  definition: FormDefinition,
  index: number,
  answers: Answers,
): Step {
  const question = definition.questions[index];
  for (const rule of definition.rules[question?.id ?? ""] ?? []) {
    if (!rule.jumpTo || !ruleMatches(rule, answers)) continue;
    if (rule.jumpTo.startsWith("e:"))
      return { kind: "ending", endingId: rule.jumpTo.slice(2) };
    const target = definition.questions.findIndex(
      (q) => q.id === rule.jumpTo.slice(2),
    );
    if (target > index) return { kind: "question", index: target };
  }
  return index + 1 < definition.questions.length
    ? { kind: "question", index: index + 1 }
    : { kind: "ending", endingId: null };
}

function answerPoints(question: Question, value: AnswerValue | undefined): number {
  if (!isAnswered(value)) return 0;
  if (question.type === "yes_no")
    return value === true ? question.yesPoints : question.noPoints;
  if (question.type === "multiple_choice" || question.type === "dropdown") {
    const picked = Array.isArray(value) ? value : [String(value)];
    return question.choices
      .filter((choice) => picked.includes(choice.label))
      .reduce((sum, choice) => sum + choice.points, 0);
  }
  return 0;
}

export interface Walk {
  path: string[];
  score: number;
  endingId: string | null;
}

/** The questions a respondent with these answers sees, their score and ending. */
export function walk(definition: FormDefinition, answers: Answers): Walk {
  const path: string[] = [];
  let score = 0;
  let index = 0;
  let jumpEnding: string | null = null;
  const seen = new Set<number>();
  while (index < definition.questions.length && !seen.has(index)) {
    seen.add(index);
    const question = definition.questions[index]!;
    path.push(question.id);
    score += answerPoints(question, answers[question.id]);
    for (const rule of definition.rules[question.id] ?? [])
      if (rule.addPoints && ruleMatches(rule, answers)) score += rule.addPoints;
    const step = nextStep(definition, index, answers);
    if (step.kind === "ending") {
      jumpEnding = step.endingId;
      break;
    }
    index = step.index;
  }
  return { path, score, endingId: chooseEnding(definition, score, jumpEnding)?.id ?? null };
}

export function chooseEnding(
  definition: FormDefinition,
  score: number,
  jumpEnding: string | null,
): Ending | undefined {
  if (jumpEnding) {
    const target = definition.endings.find((e) => e.id === jumpEnding);
    if (target) return target;
  }
  return (
    definition.endings.find(
      (e) =>
        (e.minScore !== null || e.maxScore !== null) &&
        (e.minScore === null || score >= e.minScore) &&
        (e.maxScore === null || score <= e.maxScore),
    ) ??
    definition.endings.find((e) => e.minScore === null && e.maxScore === null) ??
    definition.endings[0]
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What is wrong with this answer, or null. */
export function answerError(question: Question, value: AnswerValue | undefined): string | null {
  if (question.type === "statement") return null;
  if (!isAnswered(value)) return question.required ? "Please answer this question" : null;
  switch (question.type) {
    case "short_text":
    case "long_text":
      return typeof value === "string" && value.length <= 10000 ? null : "Too long";
    case "email":
      return typeof value === "string" && EMAIL.test(value.trim())
        ? null
        : "Enter an email address";
    case "phone": {
      // 10 to 15 digits, with or without country code, spaces and punctuation.
      const digits = typeof value === "string" ? value.replace(/\D/g, "") : "";
      return /^[\d\s()+.-]+$/.test(String(value).trim()) && digits.length >= 10 && digits.length <= 15
        ? null
        : "Enter a phone number with area code";
    }
    case "number": {
      const n = asNumber(value);
      if (!Number.isFinite(n)) return "Enter a number";
      if (question.min !== null && n < question.min) return `Enter ${question.min} or more`;
      if (question.max !== null && n > question.max) return `Enter ${question.max} or less`;
      return null;
    }
    case "date":
      return typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(value))
        ? null
        : "Enter a date";
    case "yes_no":
      return typeof value === "boolean" ? null : "Choose yes or no";
    case "rating": {
      const n = asNumber(value);
      return Number.isInteger(n) && n >= 1 && n <= question.steps ? null : "Choose a rating";
    }
    case "opinion_scale": {
      const n = asNumber(value);
      return Number.isInteger(n) && n >= question.scaleStart && n <= question.scaleEnd
        ? null
        : "Choose a value";
    }
    case "dropdown":
      return typeof value === "string" && question.choices.some((c) => c.label === value)
        ? null
        : "Choose an option";
    case "multiple_choice": {
      if (!Array.isArray(value) || value.some((v) => typeof v !== "string"))
        return "Choose an option";
      if (!question.multiple && value.length > 1) return "Choose one option";
      const labels = new Set(question.choices.map((c) => c.label));
      const others = value.filter((v) => !labels.has(v));
      if (others.length > (question.allowOther ? 1 : 0)) return "Choose from the list";
      if (others.some((v) => v.trim() === "" || v.length > 500)) return "Fill in other";
      return null;
    }
  }
}

export interface CheckedSubmission {
  errors: Record<string, string>;
  answers: Answers;
  score: number;
  endingId: string | null;
}

/** The server's check: only questions on the respondent's path count. */
export function checkSubmission(definition: FormDefinition, raw: Answers): CheckedSubmission {
  const result = walk(definition, raw);
  const errors: Record<string, string> = {};
  const answers: Answers = {};
  for (const questionId of result.path) {
    const question = definition.questions.find((q) => q.id === questionId)!;
    const value = raw[questionId];
    const error = answerError(question, value);
    if (error) errors[questionId] = error;
    else if (question.type !== "statement" && isAnswered(value)) answers[questionId] = value!;
  }
  return { errors, answers, score: result.score, endingId: result.endingId };
}

export function formatAnswer(value: AnswerValue | undefined): string {
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

/** Fills {{answer:id}}, {{hidden:name}} and {{score}}. */
export function recall(
  text: string,
  context: { answers: Answers; hidden: Record<string, string>; score: number },
): string {
  return text.replace(/\{\{\s*(answer:[a-z0-9]+|hidden:[a-z0-9_]+|score)\s*\}\}/g, (_, key: string) => {
    if (key === "score") return String(context.score);
    if (key.startsWith("hidden:")) return context.hidden[key.slice(7)] ?? "";
    return formatAnswer(context.answers[key.slice(7)]);
  });
}
