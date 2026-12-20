import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanFont, formStylesheets, hex, hiddenName, parseImport, readTheme,
  formRulesText, safeUrl, topLevelRules } from "./importer";
import { cssProblem } from "@/lib/form";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("import from an HTML page (Piotnet / WordPress)", () => {
  it("copies the questions, options, required flags, hidden fields and redirect", () => {
    const result = parseImport(fixture("passeimed-home.html"), "https://passeimed.com.br/");
    const { questions, hiddenFields, endings, welcome } = result.definition;
    expect(questions.map((q) => [q.type, q.title, q.required])).toEqual([
      ["multiple_choice", "Quem está preenchendo?", true],
      ["short_text", "Seu nome", true],
      ["phone", "Seu WhatsApp", true],
      ["multiple_choice", "Qual turno te interessa?", true],
      ["multiple_choice", "Hoje você:", true],
    ]);
    expect(questions[0]!.choices.map((c) => c.label)).toEqual(["Sou aluno(a)", "Sou pai, mãe ou responsável"]);
    expect(questions[3]!.choices.map((c) => c.label)).toEqual(["Manhã", "Tarde", "Ainda não sei"]);
    // utm_* are kept on every form already; submitted_at and the like are the plugin's own.
    expect(hiddenFields).toEqual(["origem"]);
    expect(result.definition.fieldValues).toEqual({ origem: { fixed: true, value: "LP Extensivo 2027" } });
    expect(endings[0]!.redirectUrl).toBe("https://passeimed.com.br/confirmacao-2027/");
    expect(welcome.buttonLabel).toBe("Começar");
    expect(result.definition.theme).toMatchObject({ accent: "#5b3fd9", font: "Montserrat" });
    // A web form keeps its one-page layout and the look of its fields, labels, choices and button.
    expect(result.definition.layout).toBe("page");
    expect(result.definition.welcome.enabled).toBe(false);
    const css = result.definition.theme.css;
    expect(css).toContain('[data-fb="label"] {');
    expect(css).toContain("font-family: 'Anton',sans-serif !important;");
    expect(css).toContain("border-radius: 16px !important;");
    expect(css).toContain('[data-fb="choice"][aria-pressed="true"] {');
    expect(css).toContain('[data-fb="submit"]:hover {');
    expect(cssProblem(css)).toBeNull();
  });

  it("reads the colour from the form's own stylesheet and the font from the site kit", () => {
    const html = fixture("passeimed-visita.html");
    const result = parseImport(html, "https://passeimed.com.br/visita-guiada-extensivo/", [
      fixture("piotnet-3307.css"),
    ]);
    const { questions, hiddenFields } = result.definition;
    expect(questions.map((q) => [q.type, q.required])).toEqual([
      ["short_text", true],
      ["phone", true],
      ["email", true],
    ]);
    expect(hiddenFields).toEqual(["placement", "segment"]);
    expect(result.definition.endings[0]!.redirectUrl).toBe("https://passeimed.com.br/confirmacao-lp-extensivo");
    expect(result.definition.theme).toMatchObject({ accent: "#09e006", font: "Poppins" });
    const sheets = formStylesheets(html, new URL("https://passeimed.com.br/visita-guiada-extensivo/"));
    expect(sheets.map((u) => u.pathname)).toContain("/wp-content/uploads/piotnetforms/css/3307.css");
  });

  it("handles plain forms: selects, textareas, checkbox groups and wrapping labels", () => {
    const html = `<html><head><title>Contato</title></head><body><form>
      <label for="n">Name *</label><input id="n" name="name" required>
      <label>Company size<select name="size"><option value="">Choose…</option><option>1-10</option><option value="11+">11 or more</option></select></label>
      <fieldset><legend>Interests</legend>
        <label><input type="checkbox" name="i[]" value="a"> Ads</label>
        <label><input type="checkbox" name="i[]" value="b"> SEO</label></fieldset>
      <textarea name="msg" placeholder="Your message"></textarea>
      <label><input type="checkbox" name="consent" required> I agree to the terms</label>
      <input type="number" name="age" min="18" max="99" aria-label="Age">
      <button type="submit">Send</button></form></body></html>`;
    const { definition } = parseImport(html, "https://example.com/contact");
    expect(definition.questions.map((q) => [q.type, q.title, q.required])).toEqual([
      ["short_text", "Name", true],
      ["dropdown", "Company size", false],
      ["multiple_choice", "Interests", false],
      ["long_text", "Your message", false],
      ["yes_no", "I agree to the terms", true],
      ["number", "Age", false],
    ]);
    expect(definition.questions[1]!.choices.map((c) => c.label)).toEqual(["1-10", "11 or more"]);
    expect(definition.questions[2]!.multiple).toBe(true);
    expect(definition.questions[5]!.min).toBe(18);
    expect(definition.welcome.title).toBe("Contato");
    expect(definition.welcome.buttonLabel).toBe("Start");
  });

  it("says so when the page has no form", () => {
    expect(() => parseImport("<html><body><p>hi</p></body></html>", "https://example.com/")).toThrow(/No form/);
  });
});

describe("import from Google Forms", () => {
  it("reads FB_PUBLIC_LOAD_DATA_", () => {
    const data = [
      null,
      [
        "Tell us about you",
        [
          [1, "Your name", null, 0, [[11, null, 1]]],
          [2, "Favourite colour", null, 2, [[12, [["Red"], ["Blue"]], 0]]],
          [3, "Tools you use", null, 4, [[13, [["Figma"], ["Canva"], ["", null, null, null, 1]], 1]]],
          [4, "How likely are you to recommend us?", null, 5, [[14, [["1"], ["2"], ["3"], ["4"], ["5"]], 0, ["Not likely", "Very likely"]]]],
          [5, "Upload a CV", null, 13, [[15]]],
        ],
        null, null, null, null, null, null,
        "Survey 2027",
      ],
    ];
    const html = `<html lang="pt-BR"><script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify(data)};</script></html>`;
    const result = parseImport(html, "https://docs.google.com/forms/d/e/x/viewform");
    expect(result.source).toBe("google_forms");
    expect(result.title).toBe("Survey 2027");
    const q = result.definition.questions;
    expect(q.map((x) => [x.type, x.title, x.required])).toEqual([
      ["short_text", "Your name", true],
      ["multiple_choice", "Favourite colour", false],
      ["multiple_choice", "Tools you use", true],
      ["opinion_scale", "How likely are you to recommend us?", false],
    ]);
    expect(q[2]!.multiple).toBe(true);
    expect(q[3]).toMatchObject({ scaleStart: 1, scaleEnd: 5, leftLabel: "Not likely", rightLabel: "Very likely" });
    expect(result.warnings[0]).toMatch(/1 item/);
    expect(result.definition.welcome.body).toBe("Tell us about you");
  });
});

describe("import from Typeform", () => {
  it("reads rendererData", () => {
    const form = {
      title: "Lead form",
      fields: [
        { title: "What's your *email*?", type: "email", validations: { required: true } },
        { title: "Plan", type: "multiple_choice", properties: { choices: [{ label: "Basic" }, { label: "Pro" }] } },
        { title: "Upload", type: "file_upload" },
      ],
      hidden: ["utm_source", "partner"],
      theme: { font: "Karla", colors: { button: "#0445AF" } },
      welcome_screens: [{ title: "Hi!", properties: { button_text: "Go" } }],
      thankyou_screens: [{ properties: { redirect_url: "https://example.com/thanks" } }],
    };
    const html = `<script>window.rendererData = ${JSON.stringify({ form })};</script>`;
    const result = parseImport(html, "https://acme.typeform.com/to/abc");
    expect(result.source).toBe("typeform");
    expect(result.definition.questions.map((q) => [q.type, q.title])).toEqual([
      ["email", "What's your email?"],
      ["multiple_choice", "Plan"],
    ]);
    expect(result.definition.hiddenFields).toEqual(["partner"]);
    expect(result.definition.theme).toEqual({ accent: "#0445af", font: "Karla", css: "" });
    expect(result.definition.layout).toBe("steps");
    expect(result.definition.welcome).toMatchObject({ title: "Hi!", buttonLabel: "Go" });
    expect(result.definition.endings[0]!.redirectUrl).toBe("https://example.com/thanks");
  });
});

describe("helpers", () => {
  it("only fetches public web addresses", () => {
    expect(safeUrl("https://passeimed.com.br/")).not.toBeNull();
    for (const bad of ["ftp://a.com", "http://localhost:8787", "https://10.0.0.1/", "https://u:p@a.com", "https://intranet/", "nope"])
      expect(safeUrl(bad)).toBeNull();
  });
  it("normalizes names, colours and fonts", () => {
    expect(hiddenName("form_fields[Origem Lead]")).toBe("origem_lead");
    expect(hex("#ABC")).toBe("#aabbcc");
    expect(cleanFont(`"Plus Jakarta Sans", sans-serif !important`)).toBe("Plus Jakarta Sans");
    expect(cleanFont("inherit")).toBe("");
    expect(readTheme(`<meta name="theme-color" content="#123456">`, [])).toEqual({ accent: "#123456", font: "", css: "" });
  });
});

describe("hidden field values", () => {
  it("keeps fixed values over the link and defaults when the link has none", async () => {
    const { hiddenValues } = await import("@/lib/form");
    const definition = {
      hiddenFields: ["origem", "campanha", "lead"],
      fieldValues: {
        origem: { fixed: true, value: "LP Extensivo 2027" },
        campanha: { fixed: false, value: "organico" },
      },
    };
    expect(hiddenValues(definition, { origem: "hack", lead: "x", utm_source: "ig" })).toEqual({
      utm_source: "ig",
      origem: "LP Extensivo 2027",
      campanha: "organico",
      lead: "x",
    });
    expect(hiddenValues(definition, { campanha: "black" }).campanha).toBe("black");
  });
});

describe("the form's CSS", () => {
  it("keeps only the page's own rules, not the phone versions", () => {
    const css = `/* x */ @charset "utf-8"; .f .btn{font-size:18px} @media (max-width:767px){.f .btn{font-size:12px}} .f label{color:#111}`;
    expect(topLevelRules(css)).toEqual([
      { selector: ".f .btn", body: "font-size:18px" },
      { selector: ".f label", body: "color:#111" },
    ]);
  });
  it("drops longhands a later shorthand replaces and hover values that don't change", () => {
    const css = readTheme("", [
      "form .btn{background-color:#09e006;border-style:solid;border-width:2px} form .btn{background:#5b3fd9;border:0} form .btn:hover{background:#5b3fd9;color:#fff}",
    ]).css;
    expect(css).toBe('[data-fb="submit"] {\n  background: #5b3fd9;\n  border: 0;\n}\n[data-fb="submit"]:hover {\n  color: #fff;\n}');
  });

  it("hands the site's rules for the form's parts to the review", () => {
    const text = formRulesText("<style>.page h1{color:red} form .btn{color:#fff;\n background:#000}</style>", []);
    expect(text).toBe("form .btn { color:#fff; background:#000 }\n");
  });

  it("adds the values of the site's variables those rules use", () => {
    const text = formRulesText("<style>:root{--e-global-color-a: #123456} form .btn{color:var(--e-global-color-a)}</style>", []);
    expect(text).toContain("Variables: --e-global-color-a: #123456");
  });

  it("leaves out the icon inside the button", () => {
    const css = readTheme("", [
      "#piotnetforms .p1 .piotnetforms-button-icon{font-size:12px} #piotnetforms .p1 .piotnetforms-button{background-color:#09e006}",
    ]).css;
    expect(css).toBe('[data-fb="submit"] {\n  background-color: #09e006;\n}');
  });
});
