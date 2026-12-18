// Shared steps for the suites: they drive the app the way a person does.
import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

export { expect };

/** Picks an option from a select (Base UI) by its trigger. */
export async function choose(page, trigger, option) {
  await trigger.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

/** Creates a form from the list page; returns its id. */
export async function createForm(page, title) {
  await page.goto("/");
  await page.getByTestId("new-form").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(title);
  await Promise.all([
    page.waitForURL(/\/forms\/[0-9a-f-]{36}$/),
    dialog.getByTestId("title-submit").click(),
  ]);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return page.url().split("/forms/")[1];
}

export async function saved(page) {
  await expect(page.getByTestId("save-state")).toHaveText("Saved");
}

/** Adds a question of a type through the builder's editor. */
export async function addQuestion(page, type, title, fill = async () => {}) {
  const before = await page.getByTestId("question-item").count();
  await page.getByTestId("add-question").click();
  await page.getByRole("menuitem", { name: type, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Question", { exact: true }).fill(title);
  await fill(dialog);
  await dialog.getByTestId("save-question").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("question-item")).toHaveCount(before + 1);
  await saved(page);
}

/** Opens the share and settings page; returns the public slug. */
export async function openSettings(page, formId) {
  await page.goto(`/forms/${formId}/settings`);
  const link = page.getByTestId("share-link");
  await expect(link).toContainText("http");
  return (await link.textContent()).trim().split("/f/")[1];
}

export async function setStatus(page, formId, status, extra = async () => {}) {
  await openSettings(page, formId);
  await choose(page, page.getByTestId("status-select"), status);
  await extra(page);
  await page.getByTestId("save-settings").click();
  await expect(page.getByText("Settings saved")).toBeVisible();
}

export function submit(runtime, slug, body) {
  return runtime.fetch(`/f/${slug}/submit`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The form's definition as stored, for ids the page doesn't show. */
export async function definitionOf(runtime, formId) {
  const row = await (await runtime.database()).prepare("select definition from forms where id = ?").bind(formId).first();
  return JSON.parse(row.definition);
}
