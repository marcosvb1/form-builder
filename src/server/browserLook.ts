import puppeteer from "@cloudflare/puppeteer";

/** The CSS properties read from each part of the form. */
const PROPS = [
  "color", "background-color", "background-image", "border-top-width", "border-top-style", "border-top-color",
  "border-bottom-width", "border-bottom-color", "border-radius", "font-family", "font-size", "font-weight",
  "line-height", "letter-spacing", "text-transform", "padding", "min-height", "height", "box-shadow",
];

export type PartLook = Record<string, string>;
export type FormLook = Partial<Record<"label" | "input" | "textarea" | "select" | "choice" | "choice_selected" | "submit" | "submit_hover", PartLook>>;

type BrowserEnv = { BROWSER?: unknown };

/**
 * Opens the page in Cloudflare's browser at a laptop's width and reads the
 * styles the browser really applies to the form's parts: what the site's
 * sheets, scripts and cascade add up to. Null when there is no browser or
 * no form to read.
 */
export async function readFormLook(env: object, url: string): Promise<FormLook | null> {
  const binding = (env as BrowserEnv).BROWSER;
  if (!binding) return null;
  const browser = await puppeteer.launch(binding as Parameters<typeof puppeteer.launch>[0]);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 900 });
    await page.goto(url, { waitUntil: "networkidle2", timeout: 25000 }).catch(() => undefined);
    // Bundlers may wrap functions in __name(); the page has no such helper.
    await page.evaluate("globalThis.__name = (f) => f");
    const found = await page.evaluate(markParts);
    if (!found) {
      const seen = await page.evaluate(
        () => `${document.title.slice(0, 80)} | ${location.href.slice(0, 120)} | ${document.querySelectorAll("input, textarea, select").length} inputs`,
      );
      throw new Error(`no visible form (${seen})`);
    }
    const look: FormLook = await page.evaluate(readParts, PROPS);
    if (await page.$('[data-fbx="submit"]')) {
      await page.hover('[data-fbx="submit"]').catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 400));
      const hover = (await page.evaluate(readParts, PROPS)).submit;
      if (hover) look.submit_hover = changed(look.submit ?? {}, hover);
    }
    if (await page.$('[data-fbx="choice"]')) {
      await page.evaluate(() => {
        const choice = document.querySelector<HTMLElement>('[data-fbx="choice"]');
        const input = choice?.querySelector<HTMLInputElement>("input") ?? document.querySelector<HTMLInputElement>('[data-fbx-input="choice"]');
        if (input) input.click();
        else choice?.click();
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      const selected = (await page.evaluate(readParts, PROPS)).choice;
      if (selected) look.choice_selected = changed(look.choice ?? {}, selected);
    }
    return Object.keys(look).length ? look : null;
  } finally {
    await browser.close().catch(() => undefined);
  }
}

function changed(base: PartLook, next: PartLook): PartLook {
  const out: PartLook = {};
  for (const [name, value] of Object.entries(next)) if (base[name] !== value) out[name] = value;
  return out;
}

/** Runs in the page: tags the first visible form's parts with data-fbx. */
function markParts(): boolean {
  const visible = (el: unknown): el is HTMLElement =>
    !!el && el instanceof HTMLElement && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const roots = [...document.querySelectorAll("form, #piotnetforms, .piotnetforms, .elementor-form")];
  const root =
    roots.find((r) => [...r.querySelectorAll("input:not([type=hidden]), textarea, select")].some(visible)) ?? null;
  if (!root) return false;
  const mark = (el: unknown, part: string) => {
    if (visible(el)) el.setAttribute("data-fbx", part);
  };
  const text = [...root.querySelectorAll<HTMLInputElement>("input")].find(
    (i) => ["text", "email", "tel", "number", ""].includes(i.type) && visible(i),
  );
  mark(text, "input");
  mark(root.querySelector("textarea"), "textarea");
  mark(root.querySelector("select"), "select");
  const label =
    (text?.id ? root.querySelector(`label[for="${CSS.escape(text.id)}"]`) : null) ??
    [...root.querySelectorAll("label")].find((l) => !l.querySelector("input") && visible(l));
  mark(label, "label");
  const option = root.querySelector<HTMLInputElement>("input[type=radio], input[type=checkbox]");
  if (option) {
    option.setAttribute("data-fbx-input", "choice");
    const holder =
      option.closest("label") ??
      (option.id ? root.querySelector(`label[for="${CSS.escape(option.id)}"]`) : null) ??
      option.nextElementSibling;
    mark(holder, "choice");
  }
  const submit = [
    ...root.querySelectorAll("button[type=submit], input[type=submit], .piotnetforms-button, .elementor-button, button"),
  ].find(visible);
  mark(submit, "submit");
  return true;
}

/** Runs in the page: the computed styles of each tagged part. */
function readParts(props: string[]): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const el of document.querySelectorAll("[data-fbx]")) {
    const style = getComputedStyle(el);
    const values: Record<string, string> = {};
    for (const name of props) {
      const value = style.getPropertyValue(name);
      if (value && value !== "none" && value !== "normal" && value !== "rgba(0, 0, 0, 0)" && value !== "0px")
        values[name] = value.slice(0, 200);
    }
    out[el.getAttribute("data-fbx")!] = values;
  }
  return out;
}

/** The look as lines for the review prompt. */
export function lookText(look: FormLook): string {
  return Object.entries(look)
    .filter(([, values]) => values && Object.keys(values).length)
    .map(([part, values]) => `${part}: ${Object.entries(values!).map(([k, v]) => `${k}: ${v}`).join("; ")}`)
    .join("\n");
}
