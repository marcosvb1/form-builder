import { describe, expect, it } from "vitest";
import { definitionSchema } from "@/lib/form";
import { responseEvent } from "./connector";

const definition = definitionSchema.parse({
  welcome: {},
  questions: [
    { id: "q1aa", type: "short_text", title: "Seu nome" },
    { id: "q2aa", type: "email", title: "Email" },
    { id: "q3aa", type: "long_text", title: "Conte mais" },
  ],
  endings: [{ id: "e1aa", title: "Obrigado" }],
});
const form = { id: "f", title: "Contato", ownerId: "u1", definition };

describe("the Data Connector event", () => {
  it("carries the answers as pairs, with the email and name picked out", () => {
    const data = responseEvent(form, {
      id: "r",
      submittedAt: "2026-12-18T00:00:00.000Z",
      score: 3,
      endingId: "e1aa",
      answers: { q1aa: "Ana", q2aa: " Ana@X.com ", q3aa: "oi" },
      hidden: { token: "abc" },
    });
    expect(data).toMatchObject({
      form_id: "f",
      owner_id: "u1",
      email: "ana@x.com",
      name: "Ana",
      ending: "Obrigado",
      hidden: [["token", "abc"]],
      truncated: false,
    });
    expect(data.answers).toEqual([
      ["Seu nome", "Ana"],
      ["Email", " Ana@X.com "],
      ["Conte mais", "oi"],
    ]);
  });

  it("stays under the Gateway's 8 KiB", () => {
    const many = definitionSchema.parse({
      welcome: {},
      endings: [{ id: "e1aa", title: "Fim" }],
      questions: Array.from({ length: 40 }, (_, i) => ({
        id: `q${String(i).padStart(3, "0")}`,
        type: "long_text",
        title: `Pergunta ${i}`,
      })),
    });
    const answers = Object.fromEntries(many.questions.map((q) => [q.id, "x".repeat(2000)]));
    const data = responseEvent(
      { ...form, definition: many },
      { id: "r", submittedAt: "", score: 0, endingId: null, answers, hidden: {} },
    );
    expect(new TextEncoder().encode(JSON.stringify(data)).length).toBeLessThan(8192);
    expect(data.truncated).toBe(true);
  });
});
