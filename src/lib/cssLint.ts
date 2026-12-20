/**
 * Warnings about a form's custom CSS: what parses but won't do what it
 * seems to. They never block saving; cssProblem (lib/form.ts) does that.
 */

const PROPERTIES = new Set([
  "color", "background", "background-color", "background-image", "background-size", "background-position",
  "background-repeat", "border", "border-color", "border-width", "border-style", "border-radius",
  "border-top", "border-right", "border-bottom", "border-left", "border-top-color", "border-bottom-color",
  "border-top-width", "border-bottom-width", "border-top-left-radius", "border-top-right-radius",
  "border-bottom-left-radius", "border-bottom-right-radius", "outline", "outline-color", "outline-width",
  "outline-style", "outline-offset", "box-shadow", "opacity", "font", "font-family", "font-size", "font-weight",
  "font-style", "line-height", "letter-spacing", "text-transform", "text-align", "text-decoration",
  "text-shadow", "white-space", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "padding-inline", "padding-block", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "margin-inline", "margin-block", "width", "min-width", "max-width", "height", "min-height", "max-height",
  "display", "gap", "row-gap", "column-gap", "justify-content", "align-items", "flex-direction", "flex-wrap",
  "flex", "grid-template-columns", "cursor", "transition", "transform", "filter", "backdrop-filter",
  "accent-color", "caret-color", "appearance", "box-sizing", "overflow",
]);

const HOOK = /\[data-(fb|slot)=["']?[a-z-]+["']?\]/;
const ELEMENT = /^(&\s*)?(h[1-6]|p|a|button|input|textarea|select|label|span|strong|em|small)\b/i;

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** The rules of the CSS with nesting flattened one level (no @media inside @media). */
function rulesOf(css: string): { selector: string; body: string; at?: string }[] {
  const out: { selector: string; body: string; at?: string }[] = [];
  const text = stripComments(css);
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const head = text.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth) {
      if (text[j] === "{") depth++;
      else if (text[j] === "}") depth--;
      j++;
    }
    const inner = text.slice(open + 1, j - 1);
    if (head.startsWith("@")) {
      for (const rule of rulesOf(inner)) out.push({ ...rule, at: head });
      if (!inner.includes("{")) out.push({ selector: "", body: inner, at: head });
    } else out.push({ selector: head, body: inner });
    i = j;
  }
  return out;
}

export function lintCss(css: string): string[] {
  const warnings = new Set<string>();
  const seen = new Set<string>();
  for (const rule of rulesOf(css)) {
    if (rule.at && !/^@media\b/i.test(rule.at)) {
      warnings.add(`${rule.at.split(/\s/)[0]} isn't applied inside a form's CSS`);
      continue;
    }
    if (rule.at) warnings.add(`${rule.at} only applies on some screens; check it's meant to`);
    if (!rule.selector) continue;
    for (const part of rule.selector.split(",").map((s) => s.trim())) {
      if (!part) continue;
      if (!HOOK.test(part) && !ELEMENT.test(part))
        warnings.add(`"${part}" matches nothing in the form: use the parts listed below`);
    }
    const key = `${rule.at ?? ""}|${rule.selector.replace(/\s+/g, " ")}`;
    if (seen.has(key)) warnings.add(`"${rule.selector}" is written twice; merge the two rules`);
    seen.add(key);
    const names = new Set<string>();
    let empty = true;
    // Nested rules (`&:hover { … }`) are left to the browser.
    for (const declaration of rule.body.replace(/[^;{}]*\{[^}]*\}/g, "").split(";")) {
      const at = declaration.indexOf(":");
      if (at < 0) {
        if (declaration.trim()) warnings.add(`"${declaration.trim()}" in "${rule.selector}" isn't a property: value`);
        continue;
      }
      empty = false;
      const name = declaration.slice(0, at).trim().toLowerCase();
      const value = declaration.slice(at + 1).trim();
      if (!name.startsWith("--") && !PROPERTIES.has(name))
        warnings.add(`"${name}" in "${rule.selector}" is unknown or not useful on a form`);
      if (!value) warnings.add(`"${name}" in "${rule.selector}" has no value`);
      if (/var\(/i.test(value) && !/var\(\s*--fb-/i.test(value))
        warnings.add(`"${name}" in "${rule.selector}" uses a variable from another site; write the value`);
      if (/^(inherit|initial|unset|revert)$/i.test(value)) warnings.add(`"${name}: ${value}" in "${rule.selector}" does nothing here`);
      if (/\d(vw|vh)\b/i.test(value)) warnings.add(`"${name}" in "${rule.selector}" changes with the window size (vw/vh); use px`);
      if (/!important/i.test(value)) warnings.add(`"${name}" in "${rule.selector}" uses !important; it shouldn't need it`);
      if (names.has(name)) warnings.add(`"${name}" is set twice in "${rule.selector}"; the first one does nothing`);
      names.add(name);
    }
    if (empty) warnings.add(`"${rule.selector}" is empty`);
  }
  return [...warnings].slice(0, 20);
}
