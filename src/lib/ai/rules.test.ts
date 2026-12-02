import { describe, expect, it } from "vitest";
import { fitTitle, riskyTerms } from "./rules";

describe("regras do assistente", () => {
  it("detecta marcas e personagens", () => {
    expect(riskyTerms("Cartela de adesivos Stitch fofo")).toEqual(["stitch"]);
    expect(riskyTerms("Adesivos do Flamengo e Pokémon")).toEqual(expect.arrayContaining(["flamengo", "pokémon"]));
    expect(riskyTerms("Cartela de adesivos de plantas, arte própria")).toEqual([]);
    expect(riskyTerms("Adesivos maritacas")).toEqual([]); // não confunde "mario" dentro de outra palavra
  });

  it("respeita o limite do título sem cortar palavra", () => {
    const r = fitTitle("Cartela de Adesivos A5 Vinil Laminado à Prova d'Água Plantas e Flores Kit", 60);
    expect(r.cut).toBe(true);
    expect(r.title.length).toBeLessThanOrEqual(60);
    expect(r.title.endsWith(" ")).toBe(false);
    expect(fitTitle("Curto", 60)).toEqual({ title: "Curto", cut: false });
  });
});
