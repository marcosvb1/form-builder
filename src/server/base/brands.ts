// Base dos apps (design-system/base). Não edite no app.
//
// A empresa como etiqueta no servidor: validar o que chega da tela ou da tool,
// e filtrar consultas. Nunca use a empresa para decidir acesso: isso é da
// regra de `access.ts`.
import { eq, isNull, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { BRAND_IDS, type BrandId, isBrandId } from "@/lib/brands";
import { invalid } from "./errors";

/** O filtro de empresa de uma lista: uma empresa, `none` (sem empresa) ou todas. */
export type BrandFilter = BrandId | "none" | undefined;

/**
 * O valor de `brand_id` a gravar. `null`, `""` e `"none"` limpam a empresa;
 * `undefined` não muda nada (para `update` parcial). Empresa que não existe é
 * erro para a pessoa.
 */
export function parseBrand(value: unknown): BrandId | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "" || value === "none") return null;
  if (isBrandId(value)) return value;
  throw invalid(`Empresa desconhecida: ${String(value)}.`);
}

/** Lê o filtro de uma URL ou de uma tool; vazio é "todas". */
export function parseBrandFilter(value: unknown): BrandFilter {
  if (value === undefined || value === null || value === "" || value === "all") return undefined;
  if (value === "none") return "none";
  if (isBrandId(value)) return value;
  throw invalid(`Empresa desconhecida: ${String(value)}.`);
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
  .describe(`Empresa do ativo (etiqueta, não muda acesso): ${BRAND_IDS.join(", ")}; null tira a empresa.`);

/** Campo `brand` para o input de uma tool que lista: uma empresa, `none` ou nada (todas). */
export const brandFilterInput = z
  .union([z.enum(BRAND_IDS), z.literal("none")])
  .optional()
  .describe(`Só os ativos desta empresa (${BRAND_IDS.join(", ")}), ou none para os sem empresa. Omita para todas.`);
