// A form, its settings and its responses survive a restart.
import { startRuntime } from "/home/user/oss-new/control/runtime/index.mjs";
import { addQuestion, createForm, definitionOf, expect, setStatus, submit } from "./lib.mjs";

const runtime = await startRuntime();
try {
  const page = await (await runtime.context("owner")).newPage();
  const formId = await createForm(page, "Volunteer availability");
  await addQuestion(page, "Email", "Where can we reach you?");
  await setStatus(page, formId, "Open: accepting responses");
  const slug = (await page.getByTestId("share-link").textContent()).trim().split("/f/")[1];
  const [question] = (await definitionOf(runtime, formId)).questions;
  expect((await submit(runtime, slug, { answers: { [question.id]: "kim@example.org" } })).status).toBe(201);

  await runtime.restart();

  await page.goto("/");
  const row = page.getByTestId("form-row").filter({ hasText: "Volunteer availability" });
  await expect(row.getByTestId("form-status")).toHaveText("Open");
  await expect(row.getByTestId("form-responses")).toHaveText("1");
  await page.goto(`/forms/${formId}`);
  await expect(page.getByTestId("question-title")).toHaveText(["Where can we reach you?"]);
  const csv = await (await runtime.fetch(`/export/${formId}`, { role: "owner" })).text();
  expect(csv).toContain("kim@example.org");
  expect((await runtime.fetch(`/f/${slug}`)).status).toBe(200);
} finally {
  await runtime.close();
}
