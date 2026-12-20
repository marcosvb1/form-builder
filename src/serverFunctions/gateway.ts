import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import {
  ConfigurationError,
  gatewayUrl,
  getEveryAppUser,
} from "@every-app/sdk/server";

/**
 * The Gateway's origin: the way back to the other apps, and the host the
 * light/dark cookie is set on. Null for an anonymous respondent on a public
 * form, and when the Worker has no GATEWAY_URL.
 *
 * Also who is signed in (`me`), for the account menu at the foot of the
 * sidebar (AppFrame, from the design system). Null for a respondent.
 */
export const getGatewayUrl = createServerFn().handler(async () => {
  const user = await getEveryAppUser(getRequest(), env).catch(() => null);
  if (!user) return { gatewayUrl: null, me: null };
  const me = {
    email: user.email,
    orgName: user.orgName ?? null,
    orgRole: user.orgRole,
  };
  try {
    return { gatewayUrl: new URL(gatewayUrl(env)).origin, me };
  } catch (error) {
    if (!(error instanceof ConfigurationError)) throw error;
    return { gatewayUrl: null, me };
  }
});
