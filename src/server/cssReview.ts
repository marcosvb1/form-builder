import { aiBaseUrl, createGatewayFetch, refusalFromError } from "@every-app/sdk/server";
import { z } from "zod";
import { lintCss } from "@/lib/cssLint";
import { cssProblem } from "@/lib/form";
import { lookText, readFormLook } from "@/server/browserLook";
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
Values must work without the site: never var(), write the variable's value from the Variables line instead (or leave the property out); never inherit, initial or unset.
When original rules conflict, the more specific selector wins (an id or more classes), then the later rule; a generic site-wide button or kit rule loses to the form's own rule. When you can't tell which wins, leave the property out rather than guess.
Sizes in vw or vh change with the window: write px instead (about 1vw = 14px on a laptop).
Leave out the site's layout hacks: widths, max-widths, positions, offsets, and zero paddings or margins on fields. Keep a field's padding only when the original sets a real one.
Rules: one rule per part (plus :hover or :focus only where something changes); no property set twice or overridden by a later shorthand; no icon, spinner or wrapper rules; no @media, @import or !important; url() only https; keep colours, fonts, font sizes, weights, radius, borders, padding and shadows that the original sets for that part; leave out anything the original doesn't set.
When the browser's computed styles are given, they are the truth: they are what a visitor sees on a laptop, after every sheet, script and the cascade. Write CSS that reproduces them for each part (submit_hover and choice_selected list only what changes). Skip values that are a browser default (black text, 400 weight, transparent, 0) unless the part needs them. Use the original rules only to tell which parts the site styled on purpose.
Otherwise, when the original rules are given, they are the reference: the current CSS was converted from them automatically and may carry mistakes such as phone-only sizes or an icon's size on the button.
Reply with one JSON object only, no prose and no code fence: {"css": string with \\n for line breaks, "notes": [up to 5 short sentences on what you changed and why]}`;

const answerSchema = z.object({
  css: z.string().max(20000),
  notes: z.array(z.string().max(300)).max(8).catch([]),
});

/**
 * The model's JSON answer. Models sometimes put real line breaks inside the
 * css string, which JSON doesn't allow: those are read too.
 */
export function readAnswer(content: string): z.infer<typeof answerSchema> | null {
  const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
  try {
    return answerSchema.parse(JSON.parse(json));
  } catch {
    // Fall through to the lenient reading.
  }
  const css = json.match(/"css"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
  if (css === undefined) return null;
  const unescape = (raw: string) => {
    try {
      return JSON.parse(`"${raw.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")}"`) as string;
    } catch {
      return null;
    }
  };
  const value = unescape(css);
  if (value === null) return null;
  const notes = [...(json.match(/"notes"\s*:\s*\[([\s\S]*?)\]/)?.[1] ?? "").matchAll(/"((?:[^"\\]|\\.)*)"/g)]
    .map((m) => unescape(m[1]!))
    .filter((n): n is string => !!n);
  return answerSchema.safeParse({ css: value, notes }).data ?? null;
}

/** Asks the workspace's default model to clean the CSS (a second try when the answer is unreadable). */
export async function reviewCss(env: object, css: string, original = "", computed = ""): Promise<Review> {
  try {
    return await reviewOnce(env, css, original, computed);
  } catch (error) {
    if (error instanceof ReviewError && /unreadable/.test(error.message)) return reviewOnce(env, css, original, computed);
    throw error;
  }
}

async function reviewOnce(env: object, css: string, original: string, computed: string): Promise<Review> {
  const prompt = [
    computed ? `Computed styles in the browser at 1366px wide:\n${computed}` : "",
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
        messages: [
          { role: "system", content: INSTRUCTIONS },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      const code =
        detail.match(/"message"\s*:\s*"([^"]{1,160})/)?.[1] ?? detail.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "";
      console.warn("css review refused", response.status, detail.slice(0, 500));
      throw new ReviewError(`The model didn't answer (${response.status}${code ? `: ${code}` : ""}). Try again.`);
    }
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    content = body.choices?.[0]?.message?.content ?? "";
  } catch (error) {
    if (error instanceof ReviewError) throw error;
    if (refusalFromError(error)) throw new ReviewError("AI isn't set up on your Gateway.");
    throw new ReviewError("The model didn't answer. Try again.");
  }
  const parsed = readAnswer(content);
  if (!parsed) throw new ReviewError("The review came back unreadable. Try again.");
  const next = parsed.css.trim();
  const problem = cssProblem(next);
  if (problem) throw new ReviewError(`The reviewed CSS was refused: ${problem}`);
  return { css: next, notes: parsed.notes, lint: lintCss(next) };
}

/**
 * An imported form's CSS, rewritten from what the browser shows on the site
 * (and the site's own rules); on failure it keeps the automatic conversion.
 */
export async function reviewImported(env: object, imported: Imported, url: string): Promise<Imported> {
  const theme = imported.definition.theme;
  const warnings = [...imported.warnings];
  let computed = "";
  if (imported.source === "html") {
    try {
      const look = await readFormLook(env, url);
      computed = look ? lookText(look) : "";
      if (!computed) warnings.push("The browser couldn't find the form on the page; the CSS comes from the site's sheets only.");
    } catch (error) {
      console.warn("browser look failed", error);
      const why = error instanceof Error ? error.message.slice(0, 200) : "error";
      warnings.push(`The browser couldn't read the form (${why}); the CSS comes from the site's sheets only.`);
    }
  }
  if (!computed && !imported.sourceCss && !theme.css) return imported;
  let css = theme.css;
  try {
    const review = await reviewCss(env, theme.css, imported.sourceCss ?? "", computed);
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
