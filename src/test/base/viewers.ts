// Base dos apps (design-system/base). Não edite no app.
//
// As mesmas pessoas de teste em todos os apps.
import type { EveryAppUser } from "@every-app/sdk/server";
import type { Viewer } from "@/server/base/access";

export const ORG = "org_teste";
export const OTHER_ORG = "org_outra";

/** Quem cria a coisa testada. */
export const owner: Viewer = { id: "usr_dono", orgId: ORG, orgRole: "member", email: "dono@teste.dev" };
/** Outro membro da mesma organização. */
export const colleague: Viewer = { id: "usr_colega", orgId: ORG, orgRole: "member", email: "colega@teste.dev" };
/** Um admin da organização. */
export const admin: Viewer = { id: "usr_admin", orgId: ORG, orgRole: "admin", email: "admin@teste.dev" };
/** Um admin de outra organização: não vê nada desta. */
export const outsider: Viewer = { id: "usr_fora", orgId: OTHER_ORG, orgRole: "admin", email: "fora@teste.dev" };

/** Um usuário do Gateway completo, para funções que pedem `EveryAppUser`. */
export function asUser(viewer: Viewer): EveryAppUser {
  return {
    id: viewer.id,
    email: viewer.email ?? `${viewer.id}@teste.dev`,
    orgId: viewer.orgId,
    orgRole: viewer.orgRole,
    orgName: "Teste",
    channel: "web",
    actor: { sub: viewer.id },
    scopes: [],
    jti: crypto.randomUUID(),
  };
}
