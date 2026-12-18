import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

// An in-memory SQLite with the app's migrations stands in for D1.
const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));

const forms = await import("./forms");
const { formFor } = await import("./access");

const alice = { id: "alice", email: "a@x.test", orgId: "org", orgRole: "member" as const };
const bob = { id: "bob", email: "b@x.test", orgId: "org", orgRole: "member" as const };
const admin = { id: "carol", email: "c@x.test", orgId: "org", orgRole: "admin" as const };
const stranger = { id: "dave", email: "d@x.test", orgId: "other", orgRole: "owner" as const };

beforeAll(async () => {
  const db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
  testDb.current = db;
});

describe("forms", () => {
  it("belong to their creator; admins of the same organization may read and delete", async () => {
    const { id } = await forms.createForm(alice, "Alice's");
    expect((await forms.listForms(alice, { all: false })).map((f) => f.id)).toContain(id);
    expect((await forms.listForms(bob, { all: false })).map((f) => f.id)).not.toContain(id);
    expect((await forms.listForms(bob, { all: true })).map((f) => f.id)).not.toContain(id);
    expect((await forms.listForms(admin, { all: true })).map((f) => f.id)).toContain(id);
    expect(await formFor(bob, id, "read")).toBeNull();
    expect(await formFor(stranger, id, "read")).toBeNull();
    expect(await formFor(admin, id, "read")).not.toBeNull();
    expect(await formFor(admin, id, "write")).toBeNull();
    await expect(forms.renameForm(bob, { formId: id, title: "Mine now" })).rejects.toThrow();
    await expect(forms.deleteForm(bob, { formId: id })).rejects.toThrow();
    await forms.deleteForm(admin, { formId: id });
    expect(await formFor(alice, id, "read")).toBeNull();
  });

  it("duplicates questions and endings into a new form", async () => {
    const { id } = await forms.createForm(alice, "Original");
    const copy = await forms.duplicateForm(alice, { formId: id });
    const read = await forms.getForm(alice, { formId: copy.id });
    expect(read.title).toBe("Original (copy)");
    expect(read.status).toBe("draft");
    expect(read.responses).toBe(0);
  });

  it("accepts only public http(s) webhook addresses", () => {
    expect(forms.isWebhookUrl("https://hooks.example.com/x")).toBe(true);
    expect(forms.isWebhookUrl("http://localhost:8080")).toBe(false);
    expect(forms.isWebhookUrl("http://10.0.0.1/")).toBe(false);
    expect(forms.isWebhookUrl("ftp://example.com")).toBe(false);
  });
});
