import { describe, expect, it } from "vitest";
import { readAnswer } from "./cssReview";

describe("readAnswer", () => {
  it("reads plain JSON, with prose around it", () => {
    expect(readAnswer('Here: {"css": "a { color: red; }", "notes": ["x"]} done')).toEqual({ css: "a { color: red; }", notes: ["x"] });
  });

  it("reads a css string with real line breaks", () => {
    const content = '{"css": "[data-fb=\\"submit\\"] {\n  color: #fff;\n}", "notes": ["Kept the colour."]}';
    expect(readAnswer(content)).toEqual({ css: '[data-fb="submit"] {\n  color: #fff;\n}', notes: ["Kept the colour."] });
  });

  it("gives up on an answer with no css", () => {
    expect(readAnswer("Sorry, I can't.")).toBeNull();
  });
});
