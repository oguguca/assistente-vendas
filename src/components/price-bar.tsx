import { formatBRL } from "@/lib/format";
import type { Evaluation } from "@/lib/pricing/engine";

/** Cores categóricas em ordem fixa (paleta validada para daltonismo). */
const PARTS = [
  { key: "production", label: "Custo", color: "#257de0" },
  { key: "packaging", label: "Embalagem", color: "#f47230" },
  { key: "fees", label: "Taxas e frete", color: "#00b894" },
  { key: "tax", label: "Imposto", color: "#f2a600" },
  { key: "other", label: "Rateio e reserva", color: "#ee7fac" },
  { key: "profit", label: "Lucro", color: "#008a17" },
] as const;

function values(ev: Evaluation): Record<(typeof PARTS)[number]["key"], number> {
  return {
    production: ev.production,
    packaging: ev.packaging,
    fees: ev.fees + ev.shipping,
    tax: ev.tax,
    other: ev.fixedShare + ev.reserve,
    profit: Math.max(0, ev.profit),
  };
}

/**
 * Barra segmentada: para onde vai cada real do preço.
 * Com prejuízo, o todo é o custo total (maior que o preço) e não há bloco de lucro.
 */
export function PriceBar({ evaluation }: { evaluation: Evaluation }) {
  const v = values(evaluation);
  const total = Object.values(v).reduce((s, x) => s + x, 0);
  if (total <= 0) return null;
  const parts = PARTS.map((p) => ({ ...p, value: v[p.key], share: v[p.key] / total })).filter((p) => p.value > 0.004);
  const aria = parts.map((p) => `${p.label} ${formatBRL(p.value)} (${Math.round(p.share * 100)}%)`).join(", ");

  return (
    <figure className="mt-3">
      <div role="img" aria-label={`Composição do preço de ${formatBRL(evaluation.price)}: ${aria}`} className="flex h-7 w-full gap-[2px]">
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label}: ${formatBRL(p.value)} (${Math.round(p.share * 100)}%)`}
            className="flex h-full items-center overflow-hidden rounded px-1.5 text-[11px] font-semibold"
            style={{ width: `${p.share * 100}%`, background: p.color, color: p.key === "production" || p.key === "profit" ? "#fff" : "#191919" }}
          >
            {p.share >= 0.12 && <span className="num">{Math.round(p.share * 100)}%</span>}
          </div>
        ))}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-700">
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
            {p.label} <span className="num">{formatBRL(p.value)}</span>
          </span>
        ))}
      </figcaption>
      {evaluation.profit < 0 && (
        <p className="mt-1 text-xs font-semibold text-bad">Prejuízo de {formatBRL(-evaluation.profit)}: os custos passam do preço.</p>
      )}
    </figure>
  );
}
