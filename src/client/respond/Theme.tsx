import type { CSSProperties, ReactNode } from "react";
import { cssProblem, type FormTheme } from "@/lib/form";

const GENERIC = /^(inherit|initial|unset|sans-serif|serif|monospace|cursive|system-ui|-apple-system)$/i;

/** Google Fonts to load: the theme's font and the first family each CSS rule names. */
function fontsOf(theme: FormTheme | undefined): string[] {
  const names = new Set<string>();
  if (theme?.font) names.add(theme.font);
  for (const m of (theme?.css ?? "").matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const first = m[1]!.replace(/!important/i, "").split(",")[0]!.trim().replace(/^["']|["']$/g, "");
    if (first && !GENERIC.test(first) && /^[A-Za-z0-9 ]{1,40}$/.test(first)) names.add(first);
  }
  return [...names].slice(0, 4);
}

/** Black or white, whichever reads better on the colour. */
function readableOn(colour: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
  const linear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
  return luminance > 0.4 ? "#111111" : "#ffffff";
}

/**
 * The form's own accent colour and font, for its questions only: the tokens
 * are overridden inside this box, so buttons, focus rings and selected
 * options follow it in light and dark.
 */
export function ThemeScope({ theme, children }: { theme?: FormTheme; children: ReactNode }) {
  const style: Record<string, string> = {};
  if (theme?.accent) {
    style["--primary"] = theme.accent;
    style["--primary-foreground"] = readableOn(theme.accent);
    style["--ring"] = theme.accent;
  }
  if (theme?.font) {
    const family = `"${theme.font}", var(--ds-font, system-ui), sans-serif`;
    style["--ds-font"] = family;
    style.fontFamily = family;
  }
  const fonts = fontsOf(theme);
  const css = theme?.css && cssProblem(theme.css) === null ? theme.css : "";
  return (
    <div style={style as CSSProperties} className="fb-custom">
      {fonts.length ? (
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?${fonts
            .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`)
            .join("&")}&display=swap`}
        />
      ) : null}
      {/* Nested under the wrapper, so the rules reach only this form. */}
      {css ? <style>{`.fb-custom {\n${css}\n}`}</style> : null}
      {children}
    </div>
  );
}
