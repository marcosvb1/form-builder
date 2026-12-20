// Base dos apps (design-system/base). Não edite no app.
//
// A regra de acesso única dos apps nossos:
// - tudo fica dentro da organização do Gateway (`org_id`);
// - donos e admins da organização veem e editam tudo dela;
// - o dono da linha (`owner_id`) vê e edita a sua;
// - `team` é lido pelo time da linha, `org` e `public` por toda a organização;
// - só o dono e os admins mudam ou apagam.
// Dados pessoais de verdade (histórico de uma pessoa, lido/não lido) não têm
// visibilidade: filtre por `ownedBy`, que nem admin enxerga.
import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { OrgRole } from "@every-app/sdk/server";
import type { Visibility } from "@/db/columns";
import { forbidden, notFound } from "./errors";

/** Quem está pedindo: a parte da identidade do Gateway que a regra usa. */
export interface Viewer {
  readonly id: string;
  readonly orgId: string;
  readonly orgRole: OrgRole;
  readonly email?: string;
  /** Os times da pessoa neste app (base/teams), quando o app tem times. */
  readonly teamIds?: readonly string[];
}

export const isAdmin = (viewer: Pick<Viewer, "orgRole">): boolean =>
  viewer.orgRole === "owner" || viewer.orgRole === "admin";

/** O que a regra lê de uma linha. */
export interface AccessRow {
  orgId: string;
  ownerId: string;
  visibility?: Visibility | null;
  teamId?: string | null;
}

export function canRead(viewer: Viewer, row: AccessRow): boolean {
  if (row.orgId !== viewer.orgId) return false;
  if (isAdmin(viewer) || row.ownerId === viewer.id) return true;
  switch (row.visibility) {
    case "org":
    case "public":
      return true;
    case "team":
      return !!row.teamId && (viewer.teamIds ?? []).includes(row.teamId);
    default:
      return false;
  }
}

export function canWrite(viewer: Viewer, row: AccessRow): boolean {
  return (
    row.orgId === viewer.orgId && (isAdmin(viewer) || row.ownerId === viewer.id)
  );
}

/**
 * A linha que a pessoa pode ler, ou "não encontrado". Quem não pode ler nem
 * fica sabendo que existe.
 */
export function assertRead<R extends AccessRow>(
  viewer: Viewer,
  row: R | null | undefined,
  what?: string,
): R {
  if (!row || !canRead(viewer, row)) throw notFound(what);
  return row;
}

/** A linha que a pessoa pode mudar; "sem acesso" quando só pode ler. */
export function assertWrite<R extends AccessRow>(
  viewer: Viewer,
  row: R | null | undefined,
  what?: string,
): R {
  const readable = assertRead(viewer, row, what);
  if (!canWrite(viewer, readable))
    throw forbidden("Só quem criou ou um admin pode mudar isto.");
  return readable;
}

/** As colunas da tabela que a regra usa. */
export interface AccessColumns {
  orgId: SQLiteColumn;
  ownerId: SQLiteColumn;
  visibility?: SQLiteColumn;
  teamId?: SQLiteColumn;
  /** Com lixeira: as apagadas ficam de fora. */
  deletedAt?: SQLiteColumn;
}

/** O filtro de consulta de `canRead`. */
export function visibleTo(cols: AccessColumns, viewer: Viewer): SQL {
  const live = cols.deletedAt ? isNull(cols.deletedAt) : undefined;
  if (isAdmin(viewer)) return and(eq(cols.orgId, viewer.orgId), live)!;
  const who: (SQL | undefined)[] = [eq(cols.ownerId, viewer.id)];
  if (cols.visibility) {
    who.push(inArray(cols.visibility, ["org", "public"]));
    if (cols.teamId && viewer.teamIds?.length)
      who.push(
        and(
          eq(cols.visibility, "team"),
          inArray(cols.teamId, [...viewer.teamIds]),
        ),
      );
  }
  return and(eq(cols.orgId, viewer.orgId), or(...who), live)!;
}

/** O filtro de consulta de `canWrite`. */
export function editableBy(cols: AccessColumns, viewer: Viewer): SQL {
  const live = cols.deletedAt ? isNull(cols.deletedAt) : undefined;
  return and(
    eq(cols.orgId, viewer.orgId),
    isAdmin(viewer) ? undefined : eq(cols.ownerId, viewer.id),
    live,
  )!;
}

/** Dados pessoais: só os da própria pessoa, nem admin vê os dos outros. */
export function ownedBy(cols: AccessColumns, viewer: Viewer): SQL {
  return and(eq(cols.orgId, viewer.orgId), eq(cols.ownerId, viewer.id))!;
}
