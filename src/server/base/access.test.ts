// Base dos apps (design-system/base). Não edite no app.
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, colleague, outsider, owner } from "@/test/base/viewers";
import {
  assertRead,
  assertWrite,
  canRead,
  canWrite,
  editableBy,
  ownedBy,
  visibleTo,
} from "./access";
import { AppError } from "./errors";

const things = sqliteTable("things", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull(),
  ownerId: text("owner_id").notNull(),
  visibility: text("visibility").notNull(),
  teamId: text("team_id"),
  deletedAt: text("deleted_at"),
});
const cols = things;

const rows = [
  { id: "priv", orgId: owner.orgId, ownerId: owner.id, visibility: "private", teamId: null, deletedAt: null },
  { id: "team", orgId: owner.orgId, ownerId: owner.id, visibility: "team", teamId: "t1", deletedAt: null },
  { id: "org", orgId: owner.orgId, ownerId: owner.id, visibility: "org", teamId: null, deletedAt: null },
  { id: "gone", orgId: owner.orgId, ownerId: owner.id, visibility: "org", teamId: null, deletedAt: "2026-01-01T00:00:00.000Z" },
  { id: "fora", orgId: outsider.orgId, ownerId: outsider.id, visibility: "org", teamId: null, deletedAt: null },
] as const;

describe("canRead e canWrite", () => {
  const priv = { ...rows[0] };
  const team = { ...rows[1] };
  it("o dono e o admin leem e mudam; o colega não", () => {
    expect([canRead(owner, priv), canWrite(owner, priv)]).toEqual([true, true]);
    expect([canRead(admin, priv), canWrite(admin, priv)]).toEqual([true, true]);
    expect([canRead(colleague, priv), canWrite(colleague, priv)]).toEqual([false, false]);
  });
  it("time: lê quem está no time, muda só dono e admin", () => {
    const inTeam = { ...colleague, teamIds: ["t1"] };
    expect([canRead(inTeam, team), canWrite(inTeam, team)]).toEqual([true, false]);
    expect(canRead(colleague, team)).toBe(false);
  });
  it("outra organização nunca, nem admin", () => {
    expect(canRead(outsider, { ...rows[2] })).toBe(false);
    expect(canWrite(outsider, { ...rows[2] })).toBe(false);
  });
  it("assertRead esconde o que não pode ler; assertWrite recusa quem só lê", () => {
    expect(() => assertRead(colleague, priv)).toThrow(AppError);
    try {
      assertWrite(colleague, { ...rows[2] });
    } catch (error) {
      expect((error as AppError).code).toBe("forbidden");
    }
    expect(assertWrite(admin, priv)).toBe(priv);
  });
});

describe("filtros de consulta", () => {
  const db = drizzle(createClient({ url: ":memory:" }));
  beforeAll(async () => {
    await db.run(
      "create table things (id text primary key, org_id text not null, owner_id text not null, visibility text not null, team_id text, deleted_at text)" as never,
    );
    await db.insert(things).values(rows.map((r) => ({ ...r })));
  });
  const ids = async (where: ReturnType<typeof visibleTo>) =>
    (await db.select({ id: things.id }).from(things).where(where).orderBy(things.id)).map((r) => r.id);

  it("visibleTo segue canRead e deixa de fora a lixeira", async () => {
    expect(await ids(visibleTo(cols, owner))).toEqual(["org", "priv", "team"]);
    expect(await ids(visibleTo(cols, colleague))).toEqual(["org"]);
    expect(await ids(visibleTo(cols, { ...colleague, teamIds: ["t1"] }))).toEqual(["org", "team"]);
    expect(await ids(visibleTo(cols, admin))).toEqual(["org", "priv", "team"]);
    expect(await ids(visibleTo(cols, outsider))).toEqual(["fora"]);
  });
  it("editableBy: dono e admin; ownedBy: só o dono", async () => {
    expect(await ids(editableBy(cols, colleague))).toEqual([]);
    expect(await ids(editableBy(cols, admin))).toEqual(["org", "priv", "team"]);
    expect(await ids(ownedBy(cols, admin))).toEqual([]);
    expect(await ids(ownedBy(cols, owner))).toEqual(["gone", "org", "priv", "team"]);
  });
});
