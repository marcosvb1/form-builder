import { describe, expect, it } from "vitest";
import { scriptUrlOf, siteScript } from "./analytics";

describe("OpenAnalytics script address", () => {
  it("takes the tag or the address and keeps only the site id", () => {
    const tag = `<script defer src="https://analytics.apps.example.com/script.js?siteId=031e4f75-d7be"></script>`;
    expect(scriptUrlOf(tag)).toBe("https://analytics.apps.example.com/script.js?siteId=031e4f75-d7be");
    expect(scriptUrlOf("https://a.example.com/script.js?siteId=abc&x=<b>")).toBe("https://a.example.com/script.js?siteId=abc");
  });
  it("refuses anything else", () => {
    for (const bad of ["http://a.example.com/script.js?siteId=a", "https://a.example.com/x.js?siteId=a", "https://a.example.com/script.js", "javascript:alert(1)", "nope"])
      expect(scriptUrlOf(bad)).toBeNull();
  });
});

describe("a form's own site", () => {
  const org = "https://analytics.example.com/script.js?siteId=geral";
  it("keeps the organization's OpenAnalytics and swaps only the site", () => {
    expect(siteScript(org, "marca-1")).toBe("https://analytics.example.com/script.js?siteId=marca-1");
    expect(siteScript(org, null)).toBe(org);
    expect(siteScript(org, "x&y=<b>")).toBe(org);
  });
});
