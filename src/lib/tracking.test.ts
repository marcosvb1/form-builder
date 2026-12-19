import { describe, expect, it } from "vitest";
import { TRACKING_FIELDS, hiddenValues, responseFields } from "./form";

describe("what a response keeps", () => {
  it("keeps url and every link parameter, plus its own fields", () => {
    const values = hiddenValues(
      { hiddenFields: ["turma"], fieldValues: {} },
      { url: "https://f.example/f/abc", utm_source: "ig", LC_LINK: "l1", "bad-name": "x", gclid: "", turma: "A" },
    );
    expect(values).toEqual({ url: "https://f.example/f/abc", utm_source: "ig", lc_link: "l1", turma: "A" });
  });
  it("suggests url and the UTMs before the form's own fields, without repeats", () => {
    const fields = responseFields({ hiddenFields: ["turma", "utm_source"] });
    expect(fields.slice(0, 1 + TRACKING_FIELDS.length)).toEqual(["url", ...TRACKING_FIELDS]);
    expect(fields.filter((f) => f === "utm_source")).toHaveLength(1);
  });
});

import { answerError } from "./logic";
import { questionSchema } from "./form";

describe("phone question", () => {
  const phone = questionSchema.parse({
    id: "zap1",
    type: "phone",
    title: "WhatsApp",
    required: true,
  });
  it("takes a number with area code, with or without punctuation", () => {
    expect(answerError(phone, "(79) 99123-4567")).toBeNull();
    expect(answerError(phone, "+55 79 991234567")).toBeNull();
    expect(answerError(phone, "99123")).not.toBeNull();
    expect(answerError(phone, "abc 1234567890")).not.toBeNull();
  });
});
