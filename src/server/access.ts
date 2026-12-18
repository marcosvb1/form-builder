import { isAdmin, type EveryAppUser } from "@every-app/sdk/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { forms, users } from "@/db/schema";

export type Viewer = Pick<EveryAppUser, "id" | "email" | "orgId" | "orgRole">;

/** Creates the member's record on first sight; the email follows the identity. */
export async function rememberUser(user: Viewer): Promise<void> {
  await db
    .insert(users)
    .values({ id: user.id, email: user.email, orgId: user.orgId })
    .onConflictDoUpdate({
      target: users.id,
      set: { email: user.email, orgId: user.orgId },
    });
}

/**
 * What a member may do with a form: its owner anything; an admin of the same
 * organization may read and delete it. Everyone else gets nothing, as if it
 * didn't exist.
 */
export type Access = "read" | "write" | "delete";

export async function formFor(user: Viewer, formId: string, access: Access) {
  const [form] = await db
    .select()
    .from(forms)
    .where(and(eq(forms.id, formId), eq(forms.orgId, user.orgId)))
    .limit(1);
  if (!form) return null;
  if (form.ownerId === user.id) return form;
  if (access !== "write" && isAdmin(user)) return form;
  return null;
}

class NotFound extends Error {
  constructor() {
    super("Form not found");
  }
}

export async function requireForm(user: Viewer, formId: string, access: Access) {
  const form = await formFor(user, formId, access);
  if (!form) throw new NotFound();
  return form;
}
