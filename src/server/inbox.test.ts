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
const inbox = await import("./inbox");

const alice = { id: "alice", email: "a@x.test", orgId: "org", orgRole: "member" as const };
const admin = { id: "carol", email: "c@x.test", orgId: "org", orgRole: "admin" as const };

type Db = ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  const db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
  testDb.current = db;
});

describe("envios and destinos", () => {
  it("list only the member's own forms, even for an admin", async () => {
    const db = testDb.current as Db;
    const { id } = await forms.createForm(alice, "Alice's");
    await forms.updateNotifications(alice, {
      formId: id,
      webhookUrl: "https://hooks.example.com/in",
      notifyEmail: true,
    });
    await db.insert(schema.responses).values({ id: crypto.randomUUID(), formId: id, answers: "{}" });
    await db.insert(schema.webhookDeliveries).values({
      id: crypto.randomUUID(),
      formId: id,
      responseId: "r",
      ok: false,
      httpStatus: 500,
    });

    const sent = await inbox.listSubmissions(alice, { page: 1 });
    expect(sent.total).toBe(1);
    expect(sent.rows[0]).toMatchObject({ formId: id, formTitle: "Alice's" });
    expect((await inbox.listSubmissions(admin, { page: 1 })).total).toBe(0);

    const [dest] = await inbox.listDestinations(alice);
    expect(dest).toMatchObject({
      id,
      webhookHost: "hooks.example.com",
      notifyEmail: true,
      lastDelivery: { ok: false },
      failures: 1,
    });
    expect(await inbox.listDestinations(admin)).toEqual([]);
  });
});
