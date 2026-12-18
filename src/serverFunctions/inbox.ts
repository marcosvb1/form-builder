import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { integrationStatus } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import * as inbox from "@/server/inbox";

export const listSubmissions = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => inbox.listSubmissionsInput.parse(data ?? {}))
  .handler(({ data, context: { user } }) => inbox.listSubmissions(user, data));

export const listDestinations = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    const rows = await inbox.listDestinations(user);
    let emailReady = false;
    try {
      emailReady = (await integrationStatus({ env, provider: "email" })).ready;
    } catch {
      emailReady = false;
    }
    return { rows, emailReady };
  });
