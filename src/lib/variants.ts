import { computeCost, type CostContext } from "./costs";
import { round2 } from "./format";
import type { Product } from "./types";

export interface VariationValue {
  id?: string;
  product_id: string;
  axis: "quantidade" | "tamanho";
  qty: number | null;
  width_cm: number | null;
  height_cm: number | null;
  position: number;
}

/** Quantos adesivos de w×h cabem na folha útil, testando as duas orientações. */
export function stickersPerSheet(sheetW: number, sheetH: number, w: number, h: number, gapMm: number): number {
  const g = gapMm / 10;
  const fit = (W: number, H: number, a: number, b: number) => Math.floor((W + g) / (a + g)) * Math.floor((H + g) / (b + g));
  return Math.max(fit(sheetW, sheetH, w, h), fit(sheetW, sheetH, h, w), 0);
}

/** "50, 100 150;200" → [50, 100, 150, 200] (sem repetidos, em ordem). */
export function parseQuantities(text: string): number[] {
  const nums = text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const n = Number(s.replace(/\./g, ""));
      if (!Number.isInteger(n) || n <= 0 || n > 100000) throw new Error(`Quantidade inválida: "${s}". Use números inteiros, ex.: 50, 100, 150.`);
      return n;
    });
  return [...new Set(nums)].sort((a, b) => a - b);
}

/** "3x3, 4 x 4, 3,5x5" → [{w:3,h:3},{w:4,h:4},{w:3.5,h:5}] em cm. */
export function parseSizes(text: string): { w: number; h: number }[] {
  // "AxB" com decimal opcional; no segundo número a vírgula só é decimal se não vier outro "x" logo depois.
  const re = /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+(?!\s*[x×]))?)\s*(?:cm)?/gi;
  const out: { w: number; h: number }[] = [];
  const leftover = text.replace(re, (_m, a: string, b: string) => {
    const w = Number(a.replace(",", "."));
    const h = Number(b.replace(",", "."));
    if (!(w > 0 && h > 0 && w <= 200 && h <= 200)) throw new Error(`Tamanho fora do limite: "${a}x${b}".`);
    if (!out.some((s) => s.w === w && s.h === h)) out.push({ w, h });
    return " ";
  });
  const junk = leftover.replace(/[\s,;]+/g, "");
  if (junk) throw new Error(`Tamanho inválido: "${junk}". Use o formato 3x3 (em cm), separado por vírgula.`);
  return out;
}

export function sizeLabel(w: number, h: number): string {
  const f = (n: number) => String(n).replace(".", ",");
  return `${f(w)}x${f(h)} cm`;
}

export interface VariantCost {
  key: string;
  qty: number | null;
  width: number | null;
  height: number | null;
  perSheet: number | null;
  sheets: number | null;
  production: number;
  packaging: number;
  total: number;
  warning: string | null;
}

/**
 * Custo de cada combinação (quantidade × tamanho).
 * - Ficha técnica por FOLHA: folhas = arredonda para cima (quantidade ÷ adesivos por folha).
 * - Ficha técnica por UNIDADE: custo × quantidade (o tamanho não muda o custo).
 * Mais o preparo do pedido (minutos × valor da hora, com a perda) e UMA embalagem por pedido.
 */
export function variantCosts(product: Product, ctx: CostContext, values: VariationValue[]): VariantCost[] {
  const base = computeCost(product.id, ctx);
  const qtys = values.filter((v) => v.axis === "quantidade").sort((a, b) => a.position - b.position).map((v) => v.qty!);
  const sizes = values
    .filter((v) => v.axis === "tamanho")
    .sort((a, b) => a.position - b.position)
    .map((v) => ({ w: Number(v.width_cm), h: Number(v.height_cm) }));
  if (qtys.length === 0 && sizes.length === 0) return [];

  const setup = ((product.setup_minutes ?? 0) / 60) * ctx.settings.hourly_rate * (1 + product.loss_pct / 100);
  const byFolha = product.cost_basis === "folha";
  const out: VariantCost[] = [];

  for (const s of sizes.length ? sizes : [null]) {
    for (const q of qtys.length ? qtys : [1]) {
      let production: number;
      let perSheet: number | null = null;
      let sheets: number | null = null;
      let warning: string | null = null;
      if (byFolha && s) {
        perSheet = stickersPerSheet(Number(product.sheet_width_cm), Number(product.sheet_height_cm), s.w, s.h, Number(product.sheet_gap_mm));
        if (perSheet === 0) {
          warning = `${sizeLabel(s.w, s.h)} não cabe na folha útil.`;
          production = 0;
        } else {
          sheets = Math.ceil(q / perSheet);
          production = sheets * base.production + setup;
        }
      } else {
        if (byFolha && !s) warning = "Informe os tamanhos para calcular as folhas.";
        production = q * base.production + setup;
      }
      out.push({
        key: `${q}|${s ? `${s.w}x${s.h}` : "-"}`,
        qty: qtys.length ? q : null,
        width: s?.w ?? null,
        height: s?.h ?? null,
        perSheet,
        sheets,
        production: round2(production),
        packaging: base.packaging,
        total: round2(production + base.packaging),
        warning,
      });
    }
  }
  return out;
}
