// The primary workflow: build a form with logic, scoring and recall, open it,
// answer it as a respondent, then read the results, export and notifications.
import { startRuntime } from "/home/user/oss-new/control/runtime/index.mjs";
import {
  addQuestion,
  choose,
  createForm,
  definitionOf,
  expect,
  openSettings,
  saved,
  setStatus,
  submit,
} from "./lib.mjs";

const runtime = await startRuntime();
try {
  const owner = await runtime.context("owner");
  const page = await owner.newPage();

  // F001, F008: the list, with no AI drafting while no provider is configured.
  await page.goto("/");
  await runtime.assertBackLink(page);
  await expect(page.getByRole("heading", { level: 1, name: "Forms" })).toBeVisible();
  await expect(page.getByText("No forms yet")).toBeVisible();
  await expect(page.getByTestId("draft-with-ai")).toHaveCount(0);

  // F002: welcome screen, questions of several types, endings.
  const formId = await createForm(page, "Spring workshop sign-up");
  await page.getByLabel("Title", { exact: true }).fill("Join our spring pottery workshop");
  await page.getByLabel("Text", { exact: true }).fill("Five quick questions and you're on the list.");
  await page.getByLabel("Text", { exact: true }).blur();
  await saved(page);

  await addQuestion(page, "Short text", "What's your first name?", async (d) => {
    await d.getByText("Required", { exact: true }).click();
  });
  await addQuestion(page, "Multiple choice", "How did you hear about the workshop?", async (d) => {
    await d.getByLabel("Option 1", { exact: true }).fill("Newsletter");
    await d.getByLabel("Points for option 1").fill("1");
    await d.getByLabel("Option 2", { exact: true }).fill("A friend");
    await d.getByLabel("Points for option 2").fill("2");
    await d.getByText("“Other” option").click();
    await d.getByText("Required", { exact: true }).click();
  });
  await addQuestion(page, "Yes / No", "Have you taken a class with us before?", async (d) => {
    await d.getByLabel("Points for yes").fill("3");
  });
  await addQuestion(page, "Long text", "What would you like to make?", async (d) => {
    await d.getByText("Required", { exact: true }).click();
  });
  await addQuestion(page, "Rating", "How confident are you at the wheel?");
  await addQuestion(page, "Opinion scale", "How likely are you to bring a friend?", async (d) => {
    await d.getByLabel("Low end label").fill("Not likely");
    await d.getByLabel("High end label").fill("Very likely");
  });
  await expect(page.getByTestId("question-title")).toHaveText([
    "What's your first name?",
    "How did you hear about the workshop?",
    "Have you taken a class with us before?",
    "What would you like to make?",
    "How confident are you at the wheel?",
    "How likely are you to bring a friend?",
  ]);

  // Reorder and delete.
  await page.getByRole("button", { name: "Move How likely are you to bring a friend? up" }).click();
  await saved(page);
  await expect(page.getByTestId("question-title").nth(4)).toHaveText("How likely are you to bring a friend?");
  await page.getByRole("button", { name: "Delete How likely are you to bring a friend?" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("question-item")).toHaveCount(5);
  await saved(page);

  // F003: returning students skip the long-text question, and earn 2 more points.
  await page.getByRole("button", { name: "Edit Have you taken a class with us before?" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByTestId("add-rule").click();
  await dialog.getByLabel("Value").fill("yes");
  await choose(page, dialog.getByTestId("rule-target"), "Question: How confident are you at the wheel?");
  await dialog.getByLabel("Add points").fill("2");
  await dialog.getByTestId("save-question").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await saved(page);
  await expect(page.getByText("1 rule")).toBeVisible();

  // F004: endings chosen by score, with recall.
  await page.getByRole("button", { name: "Edit ending Thanks for your answers" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("See you at the wheel,");
  await dialog.getByRole("button", { name: "Recall" }).first().click();
  await page.getByRole("menuitem", { name: "What's your first name?" }).click();
  await dialog.getByLabel("Text").fill("We'll email the details. Your score: {{score}}");
  await dialog.getByTestId("save-ending").click();
  await saved(page);
  await page.getByTestId("add-ending").click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Welcome back!");
  await dialog.getByLabel("Text").fill("Glad to have you again.");
  await dialog.getByLabel("Score from").fill("5");
  await dialog.getByTestId("save-ending").click();
  await saved(page);
  await expect(page.getByTestId("ending-item")).toHaveCount(2);
  await expect(page.getByTestId("ending-item").first()).toContainText("See you at the wheel, [What's your first name?]");

  // Preview shows the respondent view and saves nothing.
  await page.getByTestId("preview").click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Join our spring pottery workshop")).toBeVisible();
  await dialog.getByTestId("start").click();
  await expect(dialog.getByText("What's your first name?")).toBeVisible();
  await page.keyboard.press("Escape");

  // F001: status, hidden fields, F007 notifications.
  const slug = await openSettings(page, formId);
  const draftView = await runtime.fetch(`/f/${slug}`);
  expect(draftView.status).toBe(200);
  expect(await draftView.text()).toContain("This form is closed.");
  await page.getByLabel("Hidden field name").fill("source");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByTestId("hidden-example")).toContainText(`/f/${slug}?source=xxxxx`);
  await expect(page.getByTestId("hidden-example")).toContainText(runtime.hostname);
  await expect(page.getByTestId("email-off")).toBeVisible();
  await expect(page.locator('[data-slot="switch"][data-disabled]')).toHaveCount(1);
  const secret = (await page.getByTestId("webhook-secret").textContent()).trim();
  expect(secret).toMatch(/^[0-9a-f]{48}$/);
  await page.getByLabel("Webhook URL").fill("https://hooks.example.invalid/forms");
  await page.getByTestId("save-webhook").click();
  await expect(page.getByText("Notifications saved")).toBeVisible();
  await setStatus(page, formId, "Open: accepting responses");

  // F005: a respondent with the link, one question at a time.
  const visitor = await (await runtime.context(null)).newPage();
  await visitor.goto(`/f/${slug}?source=newsletter`);
  await expect(visitor.getByRole("heading", { name: "Join our spring pottery workshop" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "All apps" })).toHaveCount(0);
  await visitor.getByTestId("start").click();
  await expect(visitor.getByText("What's your first name?")).toBeVisible();
  await visitor.getByTestId("next").click();
  await expect(visitor.getByTestId("answer-error")).toHaveText("Please answer this question");
  await visitor.getByLabel("What's your first name?").fill("Dana");
  await visitor.keyboard.press("Enter");
  await expect(visitor.getByText("How did you hear about the workshop?")).toBeVisible();
  await visitor.getByRole("button", { name: "A friend" }).click();
  await visitor.getByTestId("next").click();
  await expect(visitor.getByText("Have you taken a class with us before?")).toBeVisible();
  await visitor.getByRole("button", { name: "Back" }).click();
  await expect(visitor.getByRole("button", { name: "A friend" })).toHaveAttribute("aria-pressed", "true");
  await visitor.getByTestId("next").click();
  await visitor.getByRole("button", { name: "Yes", exact: true }).click();
  await visitor.getByTestId("next").click();
  // The rule skipped the long-text question.
  await expect(visitor.getByText("How confident are you at the wheel?")).toBeVisible();
  await visitor.getByRole("button", { name: "4 of 5" }).click();
  await visitor.getByTestId("next").click();
  await expect(visitor.getByTestId("ending-screen")).toContainText("Welcome back!");

  // Request level: views, server-side validation and the other ending.
  expect((await runtime.fetch(`/f/${slug}/view`, { method: "POST" })).status).toBe(204);
  const definition = await definitionOf(runtime, formId);
  const [name, heard, before, make] = definition.questions.map((q) => q.id);
  const missing = await submit(runtime, slug, { answers: { [name]: "Lee", [heard]: ["Newsletter"], [before]: false } });
  expect(missing.status).toBe(422);
  expect((await missing.json()).errors[make]).toBeTruthy();
  const wrongChoice = await submit(runtime, slug, { answers: { [name]: "Lee", [heard]: ["Billboard", "Radio"] } });
  expect(wrongChoice.status).toBe(422);
  const second = await submit(runtime, slug, {
    answers: { [name]: "Lee", [heard]: ["A neighbour"], [before]: false, [make]: "A set of mugs" },
    hidden: { source: "poster", ignored: "x" },
    durationMs: 42000,
  });
  expect(second.status).toBe(201);
  const secondBody = await second.json();
  expect(secondBody.score).toBe(0);
  expect(secondBody.endingId).toBe(definition.endings[0].id);

  // F006: results.
  await page.goto(`/forms/${formId}/results`);
  await expect(page.getByTestId("metric-submissions")).toHaveText("2");
  await expect(page.getByTestId("metric-views")).not.toHaveText("0");
  await expect(page.getByTestId("question-summary").filter({ hasText: "How did you hear" })).toContainText("A friend");
  await expect(page.getByTestId("question-summary").filter({ hasText: "How did you hear" })).toContainText("Other");
  await expect(page.getByTestId("question-summary").filter({ hasText: "How confident" }).getByTestId("average")).toContainText("4.0");
  await expect(page.getByTestId("response-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Score" }).click();
  await expect(page).toHaveURL(/sort=score/);
  await expect(page.getByTestId("response-score")).toHaveText(["7", "0"]);
  await page.getByRole("button", { name: "Score" }).click();
  await expect(page.getByTestId("response-score")).toHaveText(["0", "7"]);
  await page.getByTestId("response-row").last().click();
  const detail = page.getByTestId("response-detail");
  await expect(detail).toContainText("Dana");
  await expect(detail).toContainText("newsletter");
  await expect(detail).toContainText("Welcome back!");
  await page.keyboard.press("Escape");

  // CSV export.
  const csv = await runtime.fetch(`/export/${formId}`, { role: "owner" });
  expect(csv.status).toBe(200);
  expect(csv.headers.get("content-type")).toContain("text/csv");
  const csvText = await csv.text();
  expect(csvText).toContain("What's your first name?");
  expect(csvText).toContain("source");
  expect(csvText).toContain("Dana");
  expect(csvText).toContain("A set of mugs");
  expect(csvText).not.toContain("ignored");

  // F007: each response was posted to the webhook after saving; the unreachable host is logged.
  await expect(async () => {
    await page.goto(`/forms/${formId}/settings`);
    await expect(page.getByTestId("delivery")).toHaveCount(2, { timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await expect(page.getByTestId("delivery").first()).toContainText("Failed");

  // F001: duplicate (no responses), rename, closing rules, delete.
  await page.goto("/");
  const row = page.getByTestId("form-row").filter({ hasText: "Spring workshop sign-up" });
  await expect(row.getByTestId("form-status")).toHaveText("Open");
  await expect(row.getByTestId("form-responses")).toHaveText("2");
  await row.getByRole("button", { name: "Actions for Spring workshop sign-up" }).click();
  await Promise.all([page.waitForURL(/\/forms\/(?!.*\/)/), page.getByRole("menuitem", { name: "Duplicate" }).click()]);
  await expect(page.getByRole("heading", { level: 1, name: "Spring workshop sign-up (copy)" })).toBeVisible();
  await expect(page.getByTestId("question-item")).toHaveCount(5);
  await expect(page.getByText("1 rule")).toBeVisible();
  const copyId = page.url().split("/forms/")[1];
  const copySlug = await openSettings(page, copyId);
  await setStatus(page, copyId, "Open: accepting responses", async (p) => {
    await p.getByLabel("Maximum responses").fill("1");
    await p.getByText("One response per browser").click();
  });
  const copyDef = await definitionOf(runtime, copyId);
  const answers = { [copyDef.questions[0].id]: "Sam", [copyDef.questions[1].id]: ["Newsletter"], [copyDef.questions[2].id]: true };
  expect((await submit(runtime, copySlug, { answers })).status).toBe(400);
  expect((await submit(runtime, copySlug, { answers, browserKey: "browser-one" })).status).toBe(201);
  expect((await submit(runtime, copySlug, { answers, browserKey: "browser-two" })).status).toBe(410);
  expect(await (await runtime.fetch(`/f/${copySlug}`)).text()).toContain("This form is closed.");
  await setStatus(page, copyId, "Open: accepting responses", async (p) => {
    await p.getByLabel("Maximum responses").fill("");
  });
  expect((await submit(runtime, copySlug, { answers, browserKey: "browser-one" })).status).toBe(409);
  await setStatus(page, copyId, "Open: accepting responses", async (p) => {
    await p.getByLabel("Close on").fill("2020-01-01T09:00");
  });
  expect(await (await runtime.fetch(`/f/${copySlug}`)).text()).toContain("This form is closed.");
  await setStatus(page, copyId, "Closed");
  expect((await submit(runtime, copySlug, { answers, browserKey: "browser-three" })).status).toBe(410);

  await page.goto("/");
  const copyRow = page.getByTestId("form-row").filter({ hasText: "Spring workshop sign-up (copy)" });
  await copyRow.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Summer workshop sign-up");
  await page.getByRole("dialog").getByTestId("title-submit").click();
  const renamed = page.getByTestId("form-row").filter({ hasText: "Summer workshop sign-up" });
  await expect(renamed).toBeVisible();
  await expect(renamed.getByTestId("form-status")).toHaveText("Closed");
  await renamed.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("form-row")).toHaveCount(1);
  expect((await runtime.fetch(`/f/${copySlug}`)).status).toBe(200);
  expect(await (await runtime.fetch(`/f/${copySlug}`)).text()).toContain("This form is closed.");

  // F006: delete a response.
  const third = await submit(runtime, slug, {
    answers: { [name]: "Robin", [heard]: ["Newsletter"], [before]: false, [make]: "A vase for my sister" },
    durationMs: 61000,
  });
  expect(third.status).toBe(201);
  await page.goto(`/forms/${formId}/results`);
  await expect(page.getByTestId("response-row")).toHaveCount(3);
  await page.getByTestId("response-row").first().click();
  await expect(page.getByTestId("response-detail")).toContainText("Robin");
  await page.getByTestId("delete-response").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("response-row")).toHaveCount(2);
  await expect(page.getByTestId("metric-submissions")).toHaveText("2");

  // A phone-sized smoke: the list and the public form fit the screen.
  const phone = await runtime.context("member", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phonePage = await phone.newPage();
  await phonePage.goto("/");
  await expect(phonePage.getByRole("heading", { level: 1, name: "Forms" })).toBeVisible();
  await expect(phonePage.getByTestId("new-form").first()).toBeVisible();
  const phoneVisitor = await (await runtime.context(null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await phoneVisitor.goto(`/f/${slug}`);
  await phoneVisitor.getByTestId("start").tap();
  await expect(phoneVisitor.getByText("What's your first name?")).toBeVisible();
  const overflow = await phoneVisitor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // The result of the workflow, for the app's picture.
  await page.goto(`/forms/${formId}/results`);
  await expect(page.getByTestId("question-summary").first()).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("main, div").forEach((el) => el.scrollTo(0, 0)));
  await expect(page.getByTestId("metrics")).toBeInViewport();
  await runtime.screenshot(page);
} finally {
  await runtime.close();
}
