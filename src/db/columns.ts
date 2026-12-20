// Base dos apps (design-system/base). Não edite no app: mude no design-system
// e rode `bash sync.sh --base <app>` de novo.
//
// As colunas que toda tabela nossa usa, com o mesmo nome e o mesmo formato em
// todos os apps. Veja base/CONVENCOES.md.
import { sql } from "drizzle-orm";
import { text } from "drizzle-orm/sqlite-core";

/** Agora em ISO 8601 com milissegundos e Z: `2026-12-08T16:00:00.000Z`. */
export const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/** O mesmo formato de `nowIso`, do lado do app. */
export const isoNow = () => new Date().toISOString();

/** Chave primária: um uuid gerado pelo app. */
export const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

/** A organização do Gateway (`user.orgId`). Toda tabela principal tem. */
export const orgId = () => text("org_id").notNull();

/** Quem é o dono da linha: o `user.id` do Gateway de quem criou. */
export const ownerId = () => text("owner_id").notNull();

export const createdAt = () => text("created_at").notNull().default(nowIso);

/** Muda sozinho a cada `update` feito pelo Drizzle. */
export const updatedAt = () =>
  text("updated_at").notNull().default(nowIso).$onUpdateFn(isoNow);

/** Só em tabelas que têm lixeira de verdade (dá para restaurar). */
export const deletedAt = () => text("deleted_at");

/**
 * Quem pode ler: `private` só o dono, `team` o time da linha (`team_id`),
 * `org` a organização inteira, `public` qualquer pessoa com o link. Cada app
 * usa só a parte de que precisa, sempre com estes nomes.
 */
export const VISIBILITIES = ["private", "team", "org", "public"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const visibility = <
  const V extends readonly [Visibility, ...Visibility[]],
>(
  allowed: V,
  fallback: V[number] = allowed[0],
) =>
  text("visibility", { enum: allowed as unknown as [V[number], ...V[number][]] })
    .notNull()
    .default(fallback);

/** O time dono da linha, quando a visibilidade é `team`. */
export const teamId = () => text("team_id");

/** id, org, criado e atualizado: o começo de toda tabela principal. */
export const baseColumns = () => ({
  id: id(),
  orgId: orgId(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** `baseColumns` mais o dono da linha. */
export const ownedColumns = () => ({ ...baseColumns(), ownerId: ownerId() });

/**
 * A empresa do ativo (etiqueta): um id de `src/lib/brands.ts`, ou null para
 * "Sem empresa". Não dá acesso a ninguém; serve para filtrar e agrupar. Sem
 * enum no banco: a lista de empresas muda sem migration.
 */
export const brandId = () => text("brand_id");
