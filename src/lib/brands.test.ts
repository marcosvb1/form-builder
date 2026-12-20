// Base dos apps (design-system/base). Não edite no app.
import { describe, expect, it } from "vitest";
import { BRANDS, brandForHost, brandName, brandOf, isBrandId } from "./brands";

describe("empresas", () => {
  it("ids únicos e em minúsculas", () => {
    const ids = BRANDS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it("cada domínio é de uma empresa só", () => {
    const all = BRANDS.flatMap((b) => [...b.domains]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("acha a empresa pelo domínio, subdomínio e URL", () => {
    expect(brandForHost("passeimed.com.br")?.id).toBe("passeimed");
    expect(brandForHost("lp.pontueidados.com.br")?.id).toBe("pontuei");
    expect(brandForHost("https://www.passeicursos.com.br/obrigado?x=1")?.id).toBe("passei");
    expect(brandForHost("mkt.genconcept.com.br")?.id).toBe("gen-concept");
    expect(brandForHost("idnsf.org.br")?.id).toBe("gen-concept");
  });

  it("não confunde domínio parecido", () => {
    expect(brandForHost("notpasseimed.com.br")).toBeUndefined();
    expect(brandForHost("passeimed.com.br.evil.com")).toBeUndefined();
    expect(brandForHost("")).toBeUndefined();
  });

  it("nome e validação", () => {
    expect(brandName("mem")).toBe("Melhores Escolas Médicas");
    expect(brandName(null)).toBe("Sem empresa");
    expect(brandName("antiga")).toBe("antiga");
    expect(brandOf("imei")?.name).toBe("IMEI");
    expect(isBrandId("passei")).toBe(true);
    expect(isBrandId("Passei")).toBe(false);
  });
});
