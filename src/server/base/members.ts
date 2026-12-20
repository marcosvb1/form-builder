// Base dos apps (design-system/base). Não edite no app.
//
// As pessoas da organização que abrem o app, com o papel no Gateway. Precisa
// de `capabilities: { members: { access: "read" } }` no everyapp.config.ts.
// Papéis e acesso se mudam no Gateway, nunca no app.
import { listMembers, refusalFromError, type OrgRole } from "@every-app/sdk/server";
import type { Viewer } from "./access";

export interface Member {
  id: string;
  email: string;
  name: string;
  role: OrgRole;
}

export interface MemberList {
  members: Member[];
  /** false quando o Gateway não listou (falta a capability, dev local...). */
  complete: boolean;
  reason?: string;
}

export const ROLE_LABEL: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
};

export async function orgMembers(
  env: object,
  viewer: Viewer,
): Promise<MemberList> {
  try {
    const { members } = await listMembers({ env });
    return {
      complete: true,
      members: members
        .map((m) => ({
          id: m.id,
          email: m.email,
          name: m.name,
          role: m.role as OrgRole,
        }))
        .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)),
    };
  } catch (error) {
    const refusal = refusalFromError(error);
    return {
      complete: false,
      reason: refusal?.code ?? "unavailable",
      members: [
        {
          id: viewer.id,
          email: viewer.email ?? "",
          name: "",
          role: viewer.orgRole,
        },
      ],
    };
  }
}
