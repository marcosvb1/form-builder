// Base dos apps (design-system/base). Não edite no app.
import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { beforeAll, describe, expect, it } from "vitest";
import { brandFilterInput, brandInput, brandWhere, parseBrand, parseBrandFilter } from "./brands";
import { AppError } from "./errors";

const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull(),
  brandId: text("brand_id"),
});

const db = drizzle(createClient({ url: ":memory:" }));

beforeAll(async () => {
  await db.run("create table assets (id text primary key, org_id text not null, brand_id text)");
  await db.insert(assets).values([
    { id: "a", orgId: "o1", brandId: "passei" },
    { id: "b", orgId: "o1", brandId: "passeimed" },
    { id: "c", orgId: "o1", brandId: null },
  ]);
});

const ids = async (filter: Parameters<typeof brandWhere>[1]) =>
  (
    await db
      .select({ id: assets.id })
      .from(assets)
      .where(and(eq(assets.orgId, "o1"), brandWhere(assets.brandId, filter)))
      .orderBy(assets.id)
  ).map((r) => r.id);

describe("empresa como etiqueta", () => {
  it("filtra por empresa, sem empresa e todas", async () => {
    expect(await ids("passei")).toEqual(["a"]);
    expect(await ids("none")).toEqual(["c"]);
    expect(await ids(undefined)).toEqual(["a", "b", "c"]);
  });

  it("valida o que chega", () => {
    expect(parseBrand("passeimed")).toBe("passeimed");
    expect(parseBrand("")).toBeNull();
    expect(parseBrand(null)).toBeNull();
    expect(parseBrand(undefined)).toBeUndefined();
    expect(() => parseBrand("outra")).toThrow(AppError);
    expect(parseBrandFilter("all")).toBeUndefined();
    expect(parseBrandFilter("none")).toBe("none");
    expect(() => parseBrandFilter("x")).toThrow(AppError);
  });

  it("inputs das tools", () => {
    expect(brandInput.parse("imei")).toBe("imei");
    expect(brandInput.parse(null)).toBeNull();
    expect(() => brandInput.parse("x")).toThrow();
    expect(brandFilterInput.parse("none")).toBe("none");
  });
});
