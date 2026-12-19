import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { integrationStatus } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import * as analytics from "@/server/analytics";
import * as inbox from "@/server/inbox";

export const listSubmissions = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => inbox.listSubmissionsInput.parse(data ?? {}))
  .handler(({ data, context: { user } }) => inbox.listSubmissions(user, data));

export const listDestinations = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    const [rows, openAnalytics] = await Promise.all([inbox.listDestinations(user), analytics.getAnalytics(user)]);
    let emailReady = false;
    try {
      emailReady = (await integrationStatus({ env, provider: "email" })).ready;
    } catch {
      emailReady = false;
    }
    return { rows, emailReady, openAnalytics };
  });

export const saveAnalytics = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => analytics.analyticsInput.parse(data))
  .handler(({ data, context: { user } }) => analytics.saveAnalytics(user, data));
