import { isAdmin } from "@every-app/sdk/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { analyticsSettings } from "@/db/schema";
import { scriptUrlOf } from "@/lib/analytics";
import type { Viewer } from "./access";

export const analyticsInput = z
  .object({
    script: z
      .string()
      .max(2000)
      .refine((v) => v.trim() === "" || scriptUrlOf(v) !== null, "Paste the site's script tag or its address (…/script.js?siteId=…)"),
  })
  .strict();

export async function getAnalytics(user: Viewer) {
  const [row] = await db
    .select({ scriptUrl: analyticsSettings.scriptUrl, updatedAt: analyticsSettings.updatedAt })
    .from(analyticsSettings)
    .where(eq(analyticsSettings.orgId, user.orgId));
  return { scriptUrl: row?.scriptUrl ?? null, updatedAt: row?.updatedAt ?? null, canEdit: isAdmin(user) };
}

/** Owners and admins set it for the whole organization; empty turns it off. */
export async function saveAnalytics(user: Viewer, input: z.infer<typeof analyticsInput>) {
  if (!isAdmin(user)) throw new Error("Only owners and admins can change this");
  const scriptUrl = input.script.trim() ? scriptUrlOf(input.script) : null;
  if (!scriptUrl) {
    await db.delete(analyticsSettings).where(eq(analyticsSettings.orgId, user.orgId));
    return { scriptUrl: null };
  }
  await db
    .insert(analyticsSettings)
    .values({ orgId: user.orgId, scriptUrl, updatedBy: user.id })
    .onConflictDoUpdate({
      target: analyticsSettings.orgId,
      set: { scriptUrl, updatedBy: user.id, updatedAt: new Date().toISOString() },
    });
  return { scriptUrl };
}

/** For the public page of a form of this organization. */
export async function scriptFor(orgId: string): Promise<string | null> {
  const [row] = await db
    .select({ scriptUrl: analyticsSettings.scriptUrl })
    .from(analyticsSettings)
    .where(eq(analyticsSettings.orgId, orgId));
  return row?.scriptUrl ?? null;
}
