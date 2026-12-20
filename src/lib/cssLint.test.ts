import { describe, expect, it } from "vitest";
import { lintCss } from "./cssLint";

describe("lintCss", () => {
  it("passes clean CSS on the form's parts", () => {
    expect(
      lintCss('[data-fb="submit"] { background: #09e006; border-radius: 8px; }\n[data-fb="submit"]:hover { color: #fff; }'),
    ).toEqual([]);
  });

  it("flags selectors that match nothing, repeats, !important and unknown properties", () => {
    const issues = lintCss(
      '.piotnetforms-button { color: red; } [data-fb="label"] { color: #111; color: #222; } [data-fb="label"] { font-size: 14px !important; zoom: 2 }',
    );
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('".piotnetforms-button" matches nothing'),
        expect.stringContaining('"color" is set twice'),
        expect.stringContaining("is written twice"),
        expect.stringContaining("!important"),
        expect.stringContaining('"zoom"'),
      ]),
    );
  });

  it("flags @media and at-rules a form can't use", () => {
    const issues = lintCss('@media (max-width: 600px) { [data-fb="submit"] { font-size: 12px } } @font-face { font-family: X }');
    expect(issues).toEqual(
      expect.arrayContaining([expect.stringContaining("@media"), expect.stringContaining("@font-face isn't applied")]),
    );
  });

  it("flags another site's variables and values that do nothing", () => {
    expect(lintCss('[data-fb="submit"] { color: var(--e-global-color-9bc); font-family: inherit }')).toEqual([
      expect.stringContaining("variable from another site"),
      expect.stringContaining("does nothing"),
    ]);
  });

  it("flags sizes tied to the window", () => {
    expect(lintCss('[data-fb="submit"] { font-size: 1.05vw }')).toEqual([expect.stringContaining("vw/vh")]);
  });

  it("reads nested states without complaining", () => {
    expect(lintCss('[data-fb="choice"] { padding: 10px; &:hover { color: #fff } }')).toEqual([]);
  });
});
