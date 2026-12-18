import { describe, expect, it } from "vitest";
import { TRACKING_FIELDS, responseFields } from "./form";

describe("tracking fields", () => {
  it("every form keeps the standard ones, then its own, without repeats", () => {
    const fields = responseFields({ hiddenFields: ["turma", "utm_source"] });
    expect(fields.slice(0, TRACKING_FIELDS.length)).toEqual([...TRACKING_FIELDS]);
    expect(fields).toContain("turma");
    expect(fields.filter((f) => f === "utm_source")).toHaveLength(1);
  });
});
