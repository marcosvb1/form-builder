// Which OpenAnalytics site a form counts in. The organization's script
// (Destinos) says which OpenAnalytics and the default site; a form may pick
// another site of that same OpenAnalytics, such as its brand's.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { forms } from "@/db/schema";
import { SITE_ID } from "@/lib/analytics";
import { requireForm, type Viewer } from "./access";
import { scriptFor } from "./analytics";
import { listSites, type ReadEnv } from "./oaRead";

export const formSiteInput = z
  .object({
    formId: z.string().uuid(),
    siteId: z.string().regex(SITE_ID, "Pick a site").nullable(),
  })
  .strict();

export async function getFormSite(user: Viewer, env: ReadEnv, formId: string) {
  const form = await requireForm(user, formId, "read");
  const orgScript = await scriptFor(form.orgId);
  if (!orgScript) return { enabled: false as const, siteId: form.analyticsSiteId };
  const defaultSiteId = new URL(orgScript).searchParams.get("siteId");
  return {
    enabled: true as const,
    siteId: form.analyticsSiteId,
    defaultSiteId,
    sites: await listSites(env, orgScript),
  };
}

export async function saveFormSite(user: Viewer, env: ReadEnv, input: z.infer<typeof formSiteInput>) {
  const form = await requireForm(user, input.formId, "write");
  let siteId = input.siteId;
  if (siteId) {
    // Without the organization's script yet, the choice is kept and used once it's on.
    const orgScript = await scriptFor(form.orgId);
    if (orgScript && siteId === new URL(orgScript).searchParams.get("siteId")) siteId = null;
    else if (orgScript) {
      const sites = await listSites(env, orgScript);
      if (sites && !sites.some((site) => site.id === siteId)) throw new Error("That site isn't in OpenAnalytics");
    }
  }
  await db
    .update(forms)
    .set({ analyticsSiteId: siteId, updatedAt: new Date().toISOString() })
    .where(eq(forms.id, form.id));
  return { siteId };
}
