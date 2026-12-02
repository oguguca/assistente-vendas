import Link from "next/link";
import { FEE_SOURCES, type StaleInfo } from "@/lib/fees/engine";
import { formatDate } from "@/lib/format";
import { MARKETPLACE_LABEL } from "@/lib/types";

const VARIANT_LABEL: Record<string, string> = { gold_special: "Clássico", gold_pro: "Premium", padrao: "" };

export function variantLabel(variant: string) {
  return VARIANT_LABEL[variant] ?? variant;
}

/** Alerta vermelho "Confira as taxas" com os links oficiais. */
export function StaleFeesAlert({ stale, maxDays }: { stale: StaleInfo[]; maxDays: number }) {
  if (stale.length === 0) return null;
  const marketplaces = [...new Set(stale.map((s) => s.table.marketplace))];
  return (
    <div role="alert" className="rounded-md border-2 border-bad bg-red-50 p-4 text-sm text-red-900">
      <p className="text-base font-semibold">Confira as taxas</p>
      <p className="mt-1">
        Estas tabelas não são conferidas há mais de {maxDays} dias. O lucro pode estar sendo calculado com taxa desatualizada.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {stale.map((s) => (
          <li key={s.table.id}>
            {MARKETPLACE_LABEL[s.table.marketplace]} {variantLabel(s.table.variant)} — versão {s.table.version}, última conferência em{" "}
            {formatDate(s.table.last_checked_at)} ({s.days} dias)
          </li>
        ))}
      </ul>
      <p className="mt-3 font-medium">Páginas oficiais:</p>
      <ul className="mt-1 space-y-1">
        {marketplaces.flatMap((m) =>
          FEE_SOURCES[m].map((src) => (
            <li key={src.url}>
              <a href={src.url} target="_blank" rel="noopener noreferrer" className="underline">
                {src.label}
              </a>
            </li>
          )),
        )}
      </ul>
      <Link href="/taxas" className="mt-3 inline-block font-medium underline">
        Ir para as tabelas de taxas →
      </Link>
    </div>
  );
}
