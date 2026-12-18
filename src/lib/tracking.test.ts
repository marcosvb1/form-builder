import { describe, expect, it } from "vitest";
import { TRACKING_FIELDS, responseFields } from "./form";

describe("tracking fields", () => {
  it("every form keeps the standard ones, then its own, without repeats", () => {
    const fields = responseFields({ hiddenFields: ["turma", "utm_source"] });
    expect(fields.slice(0, TRACKING_FIELDS.length)).toEqual([
      ...TRACKING_FIELDS,
    ]);
    expect(fields).toContain("turma");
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
