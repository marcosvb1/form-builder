// Base dos apps (design-system/base). Não edite no app.
//
// O teste-contrato de acesso: todo recurso com dono passa por ele. Diga como
// criar, ler, mudar e apagar como uma pessoa; o contrato confere a regra de
// base/src/server/base/access.ts com as pessoas de viewers.ts.
import { describe, expect, it } from "vitest";
import type { Visibility } from "@/db/columns";
import type { Viewer } from "@/server/base/access";
import { admin, colleague, outsider, owner } from "./viewers";

export interface ContractResource {
  /** Cria como `viewer` com a visibilidade dada e devolve o id. */
  create(viewer: Viewer, visibility: Visibility): Promise<string>;
  /** Lê como `viewer`: o registro, ou null/erro quando não pode. */
  read(viewer: Viewer, id: string): Promise<unknown>;
  /** Muda como `viewer`: erro ou null/false quando não pode. */
  update(viewer: Viewer, id: string): Promise<unknown>;
  /** Apaga como `viewer`: erro ou null/false quando não pode. */
  remove(viewer: Viewer, id: string): Promise<unknown>;
  /** As visibilidades que o recurso tem; sem isto, só `private`. */
  visibilities?: readonly Visibility[];
}

/** true quando a chamada foi recusada (erro, null, false ou undefined). */
async function refused(call: Promise<unknown>): Promise<boolean> {
  try {
    const result = await call;
    return result === null || result === false || result === undefined;
  } catch {
    return true;
  }
}

export function accessContract(name: string, r: ContractResource) {
  const has = (v: Visibility) => (r.visibilities ?? ["private"]).includes(v);
  describe(`${name}: regra de acesso`, () => {
    it("o dono lê, muda e apaga o seu", async () => {
      const id = await r.create(owner, "private");
      expect(await refused(r.read(owner, id))).toBe(false);
      expect(await refused(r.update(owner, id))).toBe(false);
      expect(await refused(r.remove(owner, id))).toBe(false);
    });
    it("outro membro não lê, não muda e não apaga o privado", async () => {
      const id = await r.create(owner, "private");
      expect(await refused(r.read(colleague, id))).toBe(true);
      expect(await refused(r.update(colleague, id))).toBe(true);
      expect(await refused(r.remove(colleague, id))).toBe(true);
      expect(await refused(r.read(owner, id))).toBe(false);
    });
    it("alguém de outra organização não vê nada", async () => {
      const id = await r.create(owner, has("org") ? "org" : "private");
      expect(await refused(r.read(outsider, id))).toBe(true);
      expect(await refused(r.update(outsider, id))).toBe(true);
      expect(await refused(r.remove(outsider, id))).toBe(true);
    });
    it("um admin da organização lê, muda e apaga", async () => {
      const id = await r.create(owner, "private");
      expect(await refused(r.read(admin, id))).toBe(false);
      expect(await refused(r.update(admin, id))).toBe(false);
      expect(await refused(r.remove(admin, id))).toBe(false);
    });
    if (has("org"))
      it("com visibilidade org, outro membro lê mas não muda nem apaga", async () => {
        const id = await r.create(owner, "org");
        expect(await refused(r.read(colleague, id))).toBe(false);
        expect(await refused(r.update(colleague, id))).toBe(true);
        expect(await refused(r.remove(colleague, id))).toBe(true);
        expect(await refused(r.read(owner, id))).toBe(false);
      });
  });
}
