import { notFound } from "next/navigation";
import { variantLabel } from "@/components/fee-alert";
import { Alert, PageHeader } from "@/components/ui";
import { loadFeeTables } from "@/lib/data";
import { FEE_SOURCES, pickTable } from "@/lib/fees/engine";
import { formatBRL, todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL, type Marketplace } from "@/lib/types";
import { VersionForm } from "./version-form";

export const metadata = { title: "Nova versão de taxas" };

export default async function NovaVersaoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const marketplace = sp.marketplace as Marketplace;
  if (!["shopee", "tiktok", "mercadolivre"].includes(marketplace)) notFound();
  const variant = sp.variant ?? (marketplace === "mercadolivre" ? "gold_special" : "padrao");

  const db = await createClient();
  const tables = await loadFeeTables(db);
  const today = todayISO();
  const base =
    pickTable(tables, marketplace, variant, today) ??
    tables.filter((t) => t.marketplace === marketplace && t.variant === variant)[0] ??
    null;

  // Sugestão vinda da conciliação: ?tier=80&commission=14.5&fixed=16
  const suggestion =
    sp.tier !== undefined && (sp.commission !== undefined || sp.fixed !== undefined)
      ? {
          tierMin: Number(sp.tier),
          commission: sp.commission ? Number(sp.commission) : undefined,
          fixed: sp.fixed ? Number(sp.fixed) : undefined,
        }
      : null;

  const baseTiers = base?.tiers ?? [
    { label: null, price_min: 0, price_max: null, commission_pct: 0, fixed_fee: 0, additional_pct: 0, additional_cap: null, additional_label: null },
  ];
  const tiers = baseTiers.map((t) =>
    suggestion && t.price_min === suggestion.tierMin
      ? { ...t, commission_pct: suggestion.commission ?? t.commission_pct, fixed_fee: suggestion.fixed ?? t.fixed_fee }
      : t,
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={`Nova versão — ${MARKETPLACE_LABEL[marketplace]} ${variantLabel(variant)}`}
        subtitle="A versão atual continua no histórico. Pedidos antigos seguem calculados pela versão vigente na data da venda."
      />
      {suggestion && (
        <Alert tone="warn" title="Valores sugeridos pela conciliação">
          A faixa que começa em {formatBRL(suggestion.tierMin)} foi preenchida com os valores calculados a partir das taxas
          realmente cobradas. Confira na página oficial antes de salvar.
        </Alert>
      )}
      <VersionForm
        marketplace={marketplace}
        variant={variant}
        today={today}
        initial={{
          source_urls: base?.source_urls.length ? base.source_urls : FEE_SOURCES[marketplace].map((s) => s.url),
          notes: base?.notes ?? "",
          is_estimate: base?.is_estimate ?? marketplace === "mercadolivre",
          params: (base?.params ?? {}) as Record<string, number | string>,
          tiers,
        }}
      />
    </div>
  );
}
