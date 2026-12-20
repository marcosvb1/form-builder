// Base dos apps (design-system/base). Não edite no app: mude no design-system
// e rode `bash sync.sh --base <app>` de novo.
//
// As empresas do MV, iguais em todos os apps. A empresa é uma ETIQUETA nos ativos
// do app (form, site, conta do GA4, link, automação): serve para filtrar,
// agrupar e somar. Ela não dá nem tira acesso; quem abre o app é o grupo do
// Gateway e o nível de acesso é do app.
//
// Os ids são estáveis: ficam gravados na coluna `brand_id` dos apps. Para
// renomear, mude só o `name`. Para tirar uma empresa, deixe-a com
// `retired: true` (as linhas antigas continuam mostrando o nome).

export interface Brand {
  /** Fica gravado em `brand_id`. Nunca muda. */
  readonly id: string;
  readonly name: string;
  /** Domínios da empresa; subdomínios contam (lp.pontueidados.com.br é Pontuei). */
  readonly domains: readonly string[];
  /** Arquivo em `public/brands/`, quando há. */
  readonly logo?: string;
  /** `light`: logo claro, feito para fundo escuro. */
  readonly logoTone?: "light" | "dark";
  /** Fora do seletor; as linhas antigas ainda mostram o nome. */
  readonly retired?: boolean;
}

export const BRANDS = [
  {
    id: "pontuei",
    name: "Pontuei",
    domains: ["pontueidados.com.br"],
    logo: "/brands/pontuei.webp",
    logoTone: "light",
  },
  {
    id: "passei",
    name: "Passei Cursos",
    domains: ["passeicursos.com.br", "passeicursos.com", "cursospassei.com.br"],
    logo: "/brands/passei.png",
    logoTone: "light",
  },
  {
    id: "passeimed",
    name: "PasseiMed",
    domains: ["passeimed.com.br"],
    logo: "/brands/passeimed.png",
    logoTone: "light",
  },
  { id: "imei", name: "IMEI", domains: [] },
  {
    id: "mem",
    name: "Melhores Escolas Médicas",
    domains: ["melhoresescolasmedicas.com", "melhoresescolasmedicas.net"],
    logo: "/brands/mem.svg",
    logoTone: "dark",
  },
  {
    id: "sessao-aprovacao",
    name: "Sessão da Aprovação",
    domains: [
      "sessaoaprovacaomedicina.com.br",
      "samedexperience.com",
      "samedexperience.com.br",
    ],
  },
  {
    id: "gen-concept",
    name: "Gen Concept",
    domains: ["genconcept.com.br", "genbarberbeauty.com.br", "idnsf.org.br"],
    logo: "/brands/genconcept.png",
    logoTone: "light",
  },
] as const satisfies readonly Brand[];

export type BrandId = (typeof BRANDS)[number]["id"];

export const BRAND_IDS = BRANDS.map((b) => b.id) as [BrandId, ...BrandId[]];

/** As empresas que aparecem no seletor (sem as aposentadas). */
export const ACTIVE_BRANDS: readonly Brand[] = (BRANDS as readonly Brand[]).filter(
  (b) => !b.retired,
);

export function isBrandId(value: unknown): value is BrandId {
  return typeof value === "string" && (BRAND_IDS as string[]).includes(value);
}

export function brandOf(id: string | null | undefined): Brand | undefined {
  return id ? (BRANDS as readonly Brand[]).find((b) => b.id === id) : undefined;
}

/** O nome para mostrar; `Sem empresa` quando não há. Id desconhecido aparece como está. */
export function brandName(id: string | null | undefined): string {
  if (!id) return "Sem empresa";
  return brandOf(id)?.name ?? id;
}

/**
 * A empresa de um endereço (host ou URL), pelo domínio ou subdomínio. Use para
 * sugerir a empresa de um site, de um link ou de um form importado.
 */
export function brandForHost(hostOrUrl: string | null | undefined): Brand | undefined {
  if (!hostOrUrl) return undefined;
  let host = hostOrUrl.trim().toLowerCase();
  try {
    if (host.includes("/")) host = new URL(host.includes("://") ? host : `https://${host}`).hostname;
  } catch {
    return undefined;
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  return (BRANDS as readonly Brand[]).find((b) =>
    b.domains.some((d) => host === d || host.endsWith(`.${d}`)),
  );
}
