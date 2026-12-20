import { aiBaseUrl, createGatewayFetch, refusalFromError } from "@every-app/sdk/server";
import { z } from "zod";
import { lintCss } from "@/lib/cssLint";
import { cssProblem } from "@/lib/form";
import type { Imported } from "@/server/importer";

export const reviewInput = z
  .object({ formId: z.string().uuid(), css: z.string().trim().min(1, "Write some CSS first").max(20000) })
  .strict();

export class ReviewError extends Error {}

type Review = { css: string; notes: string[]; lint: string[] };

const INSTRUCTIONS = `You review the custom CSS of one web form. The CSS is nested inside the form's wrapper, so write plain rules with no wrapper selector.
The form has only these parts; a rule for anything else matches nothing and must go:
- [data-fb="label"]: a question's title
- [data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"]: the fields
- [data-fb="choice"]: an option button; selected: [data-fb="choice"][aria-pressed="true"]
- [data-fb="submit"]: the submit and next buttons
The goal is that the form looks like the original site's form on a computer screen.
Rules: one rule per part (plus :hover or :focus only where something changes); no property set twice or overridden by a later shorthand; no icon, spinner or wrapper rules; no @media, @import or !important; url() only https; keep colours, fonts, font sizes, weights, radius, borders, padding and shadows that the original sets for that part; leave out anything the original doesn't set.
When the original rules are given, they are the reference: the current CSS was converted from them automatically and may carry mistakes such as phone-only sizes or an icon's size on the button.
Reply with JSON only, no prose: {"css": string, "notes": [up to 5 short sentences on what you changed and why]}`;

const answerSchema = z.object({
  css: z.string().max(20000),
  notes: z.array(z.string().max(300)).max(8).catch([]),
});

/** Asks the workspace's default model to clean the CSS; the answer is checked like a person's. */
export async function reviewCss(env: object, css: string, original = ""): Promise<Review> {
  const prompt = [
    original ? `Original rules from the site:\n${original}` : "",
    `Current CSS:\n${css || "(empty)"}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  let content = "";
  try {
    const fetcher = createGatewayFetch({ env });
    const response = await fetcher(`${aiBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: "default",
        max_tokens: 4000,
        temperature: 0,
        messages: [
          { role: "system", content: INSTRUCTIONS },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!response.ok) throw new ReviewError("The model didn't answer. Try again.");
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    content = body.choices?.[0]?.message?.content ?? "";
  } catch (error) {
    if (error instanceof ReviewError) throw error;
    if (refusalFromError(error)) throw new ReviewError("AI isn't set up on your Gateway.");
    throw new ReviewError("The model didn't answer. Try again.");
  }
  const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
  let parsed: z.infer<typeof answerSchema>;
  try {
    parsed = answerSchema.parse(JSON.parse(json));
  } catch {
    throw new ReviewError("The review came back unreadable. Try again.");
  }
  const next = parsed.css.trim();
  const problem = cssProblem(next);
  if (problem) throw new ReviewError(`The reviewed CSS was refused: ${problem}`);
  return { css: next, notes: parsed.notes, lint: lintCss(next) };
}

/** An imported form's CSS, reviewed against the site's own rules; on failure it keeps the conversion. */
export async function reviewImported(env: object, imported: Imported): Promise<Imported> {
  const theme = imported.definition.theme;
  if (!imported.sourceCss && !theme.css) return imported;
  const warnings = [...imported.warnings];
  let css = theme.css;
  try {
    const review = await reviewCss(env, theme.css, imported.sourceCss ?? "");
    css = review.css;
    if (review.notes.length) warnings.push(`CSS reviewed by AI: ${review.notes.join(" ")}`);
  } catch (error) {
    warnings.push(
      `The AI review of the CSS didn't run (${error instanceof Error ? error.message : "error"}); it keeps the automatic conversion.`,
    );
  }
  for (const issue of lintCss(css)) warnings.push(`CSS: ${issue}`);
  return { ...imported, definition: { ...imported.definition, theme: { ...theme, css } }, warnings };
}
