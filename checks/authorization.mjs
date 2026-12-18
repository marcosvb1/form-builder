// Who may reach what: members see only their own forms, admins may view and
// delete any, the public link exposes only an open form's questions, and the
// app has no sign-in of its own.
import { startRuntime } from "/home/user/oss-new/control/runtime/index.mjs";
import { addQuestion, createForm, expect, openSettings, setStatus, submit } from "./lib.mjs";

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/health"]);

  const ownerPage = await (await runtime.context("owner")).newPage();
  const memberPage = await (await runtime.context("member")).newPage();

  const ownerForm = await createForm(ownerPage, "Board retreat dates");
  await addQuestion(ownerPage, "Date", "Which weekend suits you?");
  const ownerSlug = await openSettings(ownerPage, ownerForm);
  const memberForm = await createForm(memberPage, "Desk move survey");
  await addQuestion(memberPage, "Short text", "Which desk would you like?");
  const memberSlug = await openSettings(memberPage, memberForm);
  await setStatus(memberPage, memberForm, "Open: accepting responses");
  await memberPage.getByLabel("Webhook URL").fill("https://hooks.example.invalid/desk");
  await memberPage.getByTestId("save-webhook").click();
  await expect(memberPage.getByText("Notifications saved")).toBeVisible();
  const memberSecret = (await memberPage.getByTestId("webhook-secret").textContent()).trim();

  // Each member lists only their own forms; only an admin sees everyone's.
  await memberPage.goto("/");
  await expect(memberPage.getByTestId("form-row")).toHaveCount(1);
  await expect(memberPage.getByText("Board retreat dates")).toHaveCount(0);
  await expect(memberPage.getByRole("radio", { name: "Everyone's" })).toHaveCount(0);
  await memberPage.goto("/?all=true");
  await expect(memberPage.getByText("Board retreat dates")).toHaveCount(0);

  // Another member's form is not found, page and export alike.
  for (const path of [`/forms/${ownerForm}`, `/forms/${ownerForm}/results`, `/forms/${ownerForm}/settings`]) {
    await memberPage.goto(path);
    await expect(memberPage.getByText("Form not found")).toBeVisible();
    await expect(memberPage.getByText("Which weekend suits you?")).toHaveCount(0);
  }
  expect((await runtime.fetch(`/export/${ownerForm}`, { role: "member" })).status).toBe(404);
  expect((await runtime.fetch(`/export/${memberForm}`, { role: "member" })).status).toBe(200);

  // A member's own server call, replayed against someone else's form, changes nothing.
  await memberPage.goto("/");
  await memberPage.getByRole("button", { name: "Actions for Desk move survey" }).click();
  await memberPage.getByRole("menuitem", { name: "Rename" }).click();
  await memberPage.getByRole("dialog").getByLabel("Name").fill("Desk move survey 2");
  const [rename] = await Promise.all([
    memberPage.waitForRequest((r) => r.method() === "POST" && r.url().includes("/_serverFn/")),
    memberPage.getByRole("dialog").getByTestId("title-submit").click(),
  ]);
  await expect(memberPage.getByText("Desk move survey 2")).toBeVisible();
  const headers = Object.fromEntries(
    Object.entries(await rename.allHeaders()).filter(([k]) => !["cookie", "host", "content-length"].includes(k) && !k.startsWith(":")),
  );
  const path = new URL(rename.url()).pathname + new URL(rename.url()).search;
  const forged = rename.postData().replaceAll(memberForm, ownerForm).replace("Desk move survey 2", "Taken over");
  const replay = await runtime.fetch(path, { role: "member", method: "POST", headers, body: forged });
  expect(await replay.text()).toContain("Form not found");
  const db = await runtime.database();
  expect((await db.prepare("select title from forms where id = ?").bind(ownerForm).first()).title).toBe("Board retreat dates");
  // The same body against the member's own form works, so the refusal above is the ownership check.
  const own = await runtime.fetch(path, { role: "member", method: "POST", headers, body: rename.postData().replace("Desk move survey 2", "Desk move survey 3") });
  expect(own.status).toBe(200);
  expect((await db.prepare("select title from forms where id = ?").bind(memberForm).first()).title).toBe("Desk move survey 3");

  // Admins (the organization owner) can view any form read-only, without its webhook secret, and delete it.
  await ownerPage.goto(`/forms/${memberForm}`);
  await expect(ownerPage.getByText("This form belongs to another member.")).toBeVisible();
  await expect(ownerPage.getByText("Which desk would you like?")).toBeVisible();
  await expect(ownerPage.getByTestId("add-question")).toBeDisabled();
  await ownerPage.goto(`/forms/${memberForm}/settings`);
  await expect(ownerPage.getByTestId("share-link")).toBeVisible();
  expect(await ownerPage.content()).not.toContain(memberSecret);
  expect((await runtime.fetch(`/export/${memberForm}`, { role: "owner" })).status).toBe(200);
  await ownerPage.goto("/?all=true");
  const row = ownerPage.getByTestId("form-row").filter({ hasText: "Desk move survey 3" });
  await expect(row).toContainText("member@example.test");
  await row.getByRole("button", { name: /^Actions for/ }).click();
  await expect(ownerPage.getByRole("menuitem", { name: "Rename" })).toHaveCount(0);
  await ownerPage.getByRole("menuitem", { name: "Delete" }).click();
  await ownerPage.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(ownerPage.getByText("Desk move survey 3")).toHaveCount(0);
  await memberPage.goto("/");
  await expect(memberPage.getByText("No forms yet")).toBeVisible();

  // Public routes: only an open form's respondent view; nothing about its owner or settings.
  const anonymous = await (await runtime.context(null)).newPage();
  await anonymous.goto(`/f/${ownerSlug}`);
  await expect(anonymous.getByTestId("closed-message")).toHaveText("This form is closed.");
  expect(await anonymous.content()).not.toContain("Which weekend suits you?");
  expect((await submit(runtime, ownerSlug, { answers: {} })).status).toBe(410);
  expect((await submit(runtime, memberSlug, { answers: {} })).status).toBe(404);
  await setStatus(ownerPage, ownerForm, "Open: accepting responses");
  const open = await runtime.fetch(`/f/${ownerSlug}`);
  expect(open.status).toBe(200);
  const html = await open.text();
  expect(html).toContain("Which weekend suits you?");
  expect(html).not.toContain("owner@example.test");
  const ownerSecret = (await db.prepare("select webhook_secret from forms where id = ?").bind(ownerForm).first()).webhook_secret;
  expect(html).not.toContain(ownerSecret);
  expect((await submit(runtime, ownerSlug, { answers: {} })).status).toBe(201);
  // Everything else stays private, for anonymous visitors and other organizations.
  for (const role of [undefined, "outsider"]) {
    for (const [method, route] of [
      ["GET", `/forms/${ownerForm}`],
      ["GET", `/export/${ownerForm}`],
      ["GET", `/f/${ownerSlug}/submit`],
      ["POST", `/f/${ownerSlug}`],
      ["POST", path],
    ]) {
      const response = await runtime.fetch(route, { role, method, headers, body: method === "POST" ? "{}" : undefined });
      expect([401, 403]).toContain(response.status);
    }
  }

  // No sign-in of its own.
  for (const route of ["/login", "/signin", "/signup", "/logout", "/auth/login"]) {
    const response = await runtime.fetch(route, { role: "member" });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toMatch(/type="password"/);
  }
  await ownerPage.goto("/");
  await expect(ownerPage.locator('input[type="password"]')).toHaveCount(0);
} finally {
  await runtime.close();
}
