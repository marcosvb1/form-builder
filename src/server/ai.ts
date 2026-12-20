import { aiBaseUrl, createGatewayFetch, refusalFromError } from "@every-app/sdk/server";
import { z } from "zod";
import {
  QUESTION_TYPES,
  blankEnding,
  definitionSchema,
  newId,
  type FormDefinition,
} from "@/lib/form";

// The workspace's default model (manifest `ai.chat`): no key of the app's own.
const MODEL = "default";

export const draftInput = z
  .object({ prompt: z.string().trim().min(10, "Describe the form in a sentence or two").max(2000) })
  .strict();

/** The default model has no status call: a refusal says when it isn't set up. */
export async function aiReady(_env: object): Promise<boolean> {
  return true;
}

const suggestion = z.object({
  title: z.string().min(1).max(200),
  intro: z.string().max(2000).default(""),
  questions: z
    .array(
      z.object({
        type: z.enum(QUESTION_TYPES).catch("short_text"),
        title: z.string().min(1).max(500),
        description: z.string().max(1000).optional(),
        required: z.boolean().optional(),
        choices: z.array(z.string().min(1).max(200)).max(20).optional(),
        multiple: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(30),
});

const INSTRUCTIONS = `You design online forms. Reply with JSON only, no prose:
{"title": string, "intro": string, "questions": [{"type": one of ${QUESTION_TYPES.join(", ")}, "title": string, "description"?: string, "required"?: boolean, "choices"?: string[] (only for multiple_choice and dropdown), "multiple"?: boolean}]}
Use 4 to 12 questions in a sensible order.`;

class DraftError extends Error {}

export async function draftDefinition(
  env: object,
  prompt: string,
): Promise<{ title: string; definition: FormDefinition }> {
  let content: string;
  try {
    const fetcher = createGatewayFetch({ env });
    const answer = await fetcher(`${aiBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        messages: [
          { role: "system", content: INSTRUCTIONS },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!answer.ok) throw new DraftError("The model didn't answer. Try again.");
    const body = (await answer.json()) as { choices?: { message?: { content?: string } }[] };
    content = body.choices?.[0]?.message?.content ?? "";
  } catch (error) {
    if (error instanceof DraftError) throw error;
    if (refusalFromError(error)) throw new DraftError("Drafting isn't set up on your Gateway.");
    throw new DraftError("The model didn't answer. Try again.");
  }
  const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
  let parsed: z.infer<typeof suggestion>;
  try {
    parsed = suggestion.parse(JSON.parse(json));
  } catch {
    throw new DraftError("The draft came back unreadable. Try again.");
  }
  const definition = definitionSchema.parse({
    welcome: { enabled: true, title: parsed.title, body: parsed.intro, buttonLabel: "Start" },
    questions: parsed.questions.map((q) => {
      const hasChoices = q.type === "multiple_choice" || q.type === "dropdown";
      const choices = hasChoices ? (q.choices ?? []).filter(Boolean) : [];
      return {
        id: newId(),
        type: hasChoices && choices.length < 2 ? "short_text" : q.type,
        title: q.title,
        description: q.description ?? "",
        required: q.required ?? false,
        multiple: q.type === "multiple_choice" && (q.multiple ?? false),
        choices: [...new Set(choices)].map((label) => ({ id: newId(), label, points: 0 })),
      };
    }),
    rules: {},
    endings: [blankEnding()],
    hiddenFields: [],
  });
  return { title: parsed.title.slice(0, 200), definition };
}
