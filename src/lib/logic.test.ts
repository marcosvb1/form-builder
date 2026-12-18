import { describe, expect, it } from "vitest";
import { definitionSchema, type FormDefinition } from "./form";
import { checkSubmission, nextStep, recall, walk } from "./logic";

const quiz: FormDefinition = definitionSchema.parse({
  welcome: { title: "Quiz" },
  questions: [
    { id: "qname", type: "short_text", title: "Name", required: true },
    {
      id: "qpick",
      type: "multiple_choice",
      title: "Pick",
      required: true,
      choices: [
        { id: "choicea", label: "Right", points: 5 },
        { id: "choiceb", label: "Wrong", points: 0 },
      ],
    },
    { id: "qwhy", type: "long_text", title: "Why wrong?", required: true },
    { id: "qrate", type: "rating", title: "Rate", steps: 5 },
  ],
  rules: {
    qpick: [
      {
        id: "rule1",
        conditions: [{ questionId: "qpick", operator: "equals", value: "Right" }],
        jumpTo: "q:qrate",
        addPoints: 2,
      },
    ],
  },
  endings: [
    { id: "elow", title: "Keep practising {{answer:qname}}", maxScore: 4 },
    { id: "ehigh", title: "Top score {{score}}", minScore: 5 },
  ],
});

describe("logic", () => {
  it("jumps past questions when a rule matches and skips their required check", () => {
    expect(nextStep(quiz, 1, { qpick: ["Right"] })).toEqual({ kind: "question", index: 3 });
    const checked = checkSubmission(quiz, { qname: "Ana", qpick: ["Right"], qwhy: "ignored" });
    expect(checked.errors).toEqual({});
    expect(checked.answers).toEqual({ qname: "Ana", qpick: ["Right"] });
    expect(checked.score).toBe(7);
    expect(checked.endingId).toBe("ehigh");
  });

  it("continues to the next question otherwise and requires it", () => {
    expect(nextStep(quiz, 1, { qpick: ["Wrong"] })).toEqual({ kind: "question", index: 2 });
    const checked = checkSubmission(quiz, { qname: "Ana", qpick: ["Wrong"] });
    expect(checked.errors.qwhy).toBeTruthy();
    expect(walk(quiz, { qname: "Ana", qpick: ["Wrong"], qwhy: "x" }).endingId).toBe("elow");
  });

  it("rejects values outside the question's choices", () => {
    expect(checkSubmission(quiz, { qname: "A", qpick: ["Hacked"] }).errors.qpick).toBeTruthy();
    expect(checkSubmission(quiz, { qname: "A", qpick: ["Right"], qrate: 9 }).errors.qrate).toBeTruthy();
  });

  it("recalls answers, hidden fields and the score", () => {
    expect(
      recall("Hi {{answer:qname}} from {{hidden:source}}, {{score}}", {
        answers: { qname: "Ana" },
        hidden: { source: "mail" },
        score: 3,
      }),
    ).toBe("Hi Ana from mail, 3");
  });

  it("refuses jumps backwards", () => {
    const bad = { ...quiz, rules: { qpick: [{ ...quiz.rules.qpick![0]!, jumpTo: "q:qname" }] } };
    expect(definitionSchema.safeParse(bad).success).toBe(false);
  });
});
