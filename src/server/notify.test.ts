import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
const { sign } = await import("./notify");

describe("webhook signature", () => {
  it("is the hex HMAC-SHA256 of the body", async () => {
    const body = JSON.stringify({ hello: "world" });
    expect(await sign("secret", body)).toBe(createHmac("sha256", "secret").update(body).digest("hex"));
  });
});
