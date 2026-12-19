import type { CSSProperties, ReactNode } from "react";
import type { FormTheme } from "@/lib/form";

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
  return (
    <div style={style as CSSProperties}>
      {theme?.font ? (
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(theme.font).replace(/%20/g, "+")}:wght@400;500;600;700&display=swap`}
        />
      ) : null}
      {children}
    </div>
  );
}
