// Base dos apps (design-system/base). Não edite no app.
//
// A empresa como etiqueta nas telas: o selo na linha, o campo no formulário e o
// filtro da lista. A empresa não muda quem vê o quê.
import type * as React from "react";
import { Badge } from "@/client/components/ui/badge";
import { NativeSelect } from "@/client/components/ui/native-select";
import { ACTIVE_BRANDS, brandName, brandOf } from "@/lib/brands";

/** O nome da empresa num selo; nada quando o ativo não tem empresa (a menos que `showNone`). */
export function BrandBadge({
  brandId,
  showNone = false,
}: {
  brandId: string | null | undefined;
  showNone?: boolean;
}) {
  if (!brandId && !showNone) return null;
  return (
    <Badge variant="outline" title={brandId ? `Empresa: ${brandName(brandId)}` : undefined}>
      {brandName(brandId)}
    </Badge>
  );
}

function options(current: string | null | undefined) {
  const list = [...ACTIVE_BRANDS];
  // Uma empresa aposentada (ou desconhecida) ainda aparece na linha que a usa.
  if (current && !list.some((b) => b.id === current)) {
    list.push(brandOf(current) ?? { id: current, name: current, domains: [] });
  }
  return list;
}

/**
 * O campo "Empresa" de um formulário. `value` vazio é "Sem empresa". Para sugerir
 * a empresa de um site ou link, use `brandForHost(url)?.id` como valor inicial.
 */
export function BrandSelect({
  value,
  onValueChange,
  ...props
}: Omit<React.ComponentProps<typeof NativeSelect>, "value" | "onChange"> & {
  value: string | null | undefined;
  onValueChange: (brandId: string | null) => void;
}) {
  return (
    <NativeSelect
      aria-label="Empresa"
      {...props}
      value={value ?? ""}
      onChange={(e) => onValueChange(e.target.value || null)}
    >
      <option value="">Sem empresa</option>
      {options(value).map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </NativeSelect>
  );
}

/**
 * O filtro de empresa de uma lista: "Todas as empresas", cada empresa, "Sem empresa".
 * O valor vai para a URL como `?empresa=` e para o servidor em `parseBrandFilter`.
 */
export function BrandFilter({
  value,
  onValueChange,
  wrapperClassName = "w-48",
}: {
  value: string | undefined;
  onValueChange: (filter: string | undefined) => void;
  wrapperClassName?: string;
}) {
  return (
    <NativeSelect
      aria-label="Filtrar por empresa"
      selectSize="sm"
      wrapperClassName={wrapperClassName}
      value={value ?? ""}
      onChange={(e) => onValueChange(e.target.value || undefined)}
    >
      <option value="">Todas as empresas</option>
      {options(value === "none" ? undefined : value).map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
      <option value="none">Sem empresa</option>
    </NativeSelect>
  );
}
