// Base dos apps (design-system/base). Não edite no app.
//
// A marca como etiqueta no servidor: validar o que chega da tela ou da tool,
// e filtrar consultas. Nunca use a marca para decidir acesso: isso é da
// regra de `access.ts`.
import { eq, isNull, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { BRAND_IDS, type BrandId, isBrandId } from "@/lib/brands";
import { invalid } from "./errors";

/** O filtro de marca de uma lista: uma marca, `none` (sem marca) ou todas. */
export type BrandFilter = BrandId | "none" | undefined;

/**
 * O valor de `brand_id` a gravar. `null`, `""` e `"none"` limpam a marca;
 * `undefined` não muda nada (para `update` parcial). Marca que não existe é
 * erro para a pessoa.
 */
export function parseBrand(value: unknown): BrandId | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "" || value === "none") return null;
  if (isBrandId(value)) return value;
  throw invalid(`Marca desconhecida: ${String(value)}.`);
}

/** Lê o filtro de uma URL ou de uma tool; vazio é "todas". */
export function parseBrandFilter(value: unknown): BrandFilter {
  if (value === undefined || value === null || value === "" || value === "all") return undefined;
  if (value === "none") return "none";
  if (isBrandId(value)) return value;
  throw invalid(`Marca desconhecida: ${String(value)}.`);
}

/** A condição para o `where`, ou `undefined` (todas). Junte com `and(...)`. */
export function brandWhere(column: SQLiteColumn, filter: BrandFilter): SQL | undefined {
  if (filter === undefined) return undefined;
  if (filter === "none") return isNull(column);
  return eq(column, filter);
}

/** Campo `brand` para o input de uma tool que cria ou muda um ativo. */
export const brandInput = z
  .enum(BRAND_IDS)
  .nullable()
  .optional()
  .describe(`Marca do ativo (etiqueta, não muda acesso): ${BRAND_IDS.join(", ")}; null tira a marca.`);

/** Campo `brand` para o input de uma tool que lista: uma marca, `none` ou nada (todas). */
export const brandFilterInput = z
  .union([z.enum(BRAND_IDS), z.literal("none")])
  .optional()
  .describe(`Só os ativos desta marca (${BRAND_IDS.join(", ")}), ou none para os sem marca. Omita para todas.`);
