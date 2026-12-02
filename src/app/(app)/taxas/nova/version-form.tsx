"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, Card, DecimalInput, Field, Input, Textarea } from "@/components/ui";
import type { FeeTier } from "@/lib/fees/types";
import { parseDecimal } from "@/lib/format";
import type { Marketplace } from "@/lib/types";
import { createFeeVersion } from "../actions";

type Row = Record<keyof Omit<FeeTier, "id" | "fee_table_id">, string>;

const EMPTY_ROW: Row = {
  label: "",
  price_min: "",
  price_max: "",
  commission_pct: "",
  fixed_fee: "",
  additional_pct: "0",
  additional_cap: "",
  additional_label: "",
};

function toRow(t: FeeTier): Row {
  const n = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));
  return {
    label: t.label ?? "",
    price_min: n(t.price_min),
    price_max: n(t.price_max),
    commission_pct: n(t.commission_pct),
    fixed_fee: n(t.fixed_fee),
    additional_pct: n(t.additional_pct),
    additional_cap: n(t.additional_cap),
    additional_label: t.additional_label ?? "",
  };
}

export function VersionForm({
  marketplace,
  variant,
  today,
  initial,
}: {
  marketplace: Marketplace;
  variant: string;
  today: string;
  initial: {
    source_urls: string[];
    notes: string;
    is_estimate: boolean;
    params: Record<string, number | string>;
    tiers: FeeTier[];
  };
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial.tiers.map(toRow));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function update(i: number, key: keyof Row, value: string) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const tiers = rows.map((r) => ({
      label: r.label.trim() || null,
      price_min: parseDecimal(r.price_min) ?? 0,
      price_max: parseDecimal(r.price_max),
      commission_pct: parseDecimal(r.commission_pct) ?? 0,
      fixed_fee: parseDecimal(r.fixed_fee) ?? 0,
      additional_pct: parseDecimal(r.additional_pct) ?? 0,
      additional_cap: parseDecimal(r.additional_cap),
      additional_label: r.additional_label.trim() || null,
    }));
    const params: Record<string, number | string> = { ...initial.params };
    if (marketplace === "shopee") params.cpf_high_volume_fee = parseDecimal(String(f.get("cpf_fee") ?? "")) ?? 0;
    if (marketplace === "mercadolivre") params.free_shipping_min_price = parseDecimal(String(f.get("free_ship") ?? "")) ?? 79;

    start(async () => {
      const res = await createFeeVersion({
        marketplace,
        variant,
        valid_from: String(f.get("valid_from")),
        last_checked_at: String(f.get("last_checked_at")),
        source_urls: String(f.get("source_urls"))
          .split(/\s+/)
          .map((s) => s.trim())
          .filter(Boolean),
        is_estimate: f.get("is_estimate") === "on",
        notes: String(f.get("notes") ?? "").trim() || null,
        params,
        tiers,
      });
      if (res.ok) {
        router.push("/taxas");
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card title="Vigência e fonte">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Início da vigência" hint="Data a partir da qual o marketplace cobra os novos valores.">
            <Input type="date" name="valid_from" defaultValue={today} required />
          </Field>
          <Field label="Data da conferência">
            <Input type="date" name="last_checked_at" defaultValue={today} max={today} required />
          </Field>
          <Field label="Links oficiais (um por linha)" className="sm:col-span-2">
            <Textarea name="source_urls" defaultValue={initial.source_urls.join("\n")} required />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <Textarea name="notes" defaultValue={initial.notes} />
          </Field>
          {marketplace === "shopee" && (
            <Field label="Adicional por item para vendedor CPF com mais de 450 pedidos em 90 dias (R$)">
              <DecimalInput name="cpf_fee" defaultValue={Number(initial.params.cpf_high_volume_fee ?? 3)} />
            </Field>
          )}
          {marketplace === "mercadolivre" && (
            <Field label="Frete grátis pago pelo vendedor a partir de (R$)">
              <DecimalInput name="free_ship" defaultValue={Number(initial.params.free_shipping_min_price ?? 79)} />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="is_estimate" defaultChecked={initial.is_estimate} className="h-4 w-4" />
            Marcar como ESTIMATIVA (valores não oficiais)
          </label>
        </div>
      </Card>

      <Card title="Faixas de preço">
        <p className="mb-3 text-xs text-muted">
          Percentuais em %, valores em R$. O adicional é uma taxa percentual extra (ex.: Programa de Taxa de Envio do
          TikTok) com teto opcional por item.
        </p>
        <div className="space-y-3">
          {rows.map((r, i) => (
            <fieldset key={i} className="grid grid-cols-2 gap-2 rounded-md border border-line p-3 sm:grid-cols-4 lg:grid-cols-8">
              <legend className="px-1 text-xs font-semibold text-muted">Faixa {i + 1}</legend>
              <Field label="Nome" className="col-span-2">
                <Input value={r.label} onChange={(e) => update(i, "label", e.target.value)} />
              </Field>
              <Field label="Preço mín.">
                <DecimalInput value={r.price_min} onChange={(e) => update(i, "price_min", e.target.value)} required />
              </Field>
              <Field label="Preço máx.">
                <DecimalInput value={r.price_max} placeholder="sem limite" onChange={(e) => update(i, "price_max", e.target.value)} />
              </Field>
              <Field label="Comissão %">
                <DecimalInput value={r.commission_pct} onChange={(e) => update(i, "commission_pct", e.target.value)} />
              </Field>
              <Field label="Taxa fixa R$">
                <DecimalInput value={r.fixed_fee} onChange={(e) => update(i, "fixed_fee", e.target.value)} />
              </Field>
              <Field label="Adicional %">
                <DecimalInput value={r.additional_pct} onChange={(e) => update(i, "additional_pct", e.target.value)} />
              </Field>
              <Field label="Teto adic. R$">
                <DecimalInput value={r.additional_cap} placeholder="sem teto" onChange={(e) => update(i, "additional_cap", e.target.value)} />
              </Field>
              <Field label="Nome do adicional" className="col-span-2 sm:col-span-3">
                <Input value={r.additional_label} onChange={(e) => update(i, "additional_label", e.target.value)} />
              </Field>
              <div className="col-span-2 flex items-end sm:col-span-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                  disabled={rows.length === 1}
                >
                  Remover
                </Button>
              </div>
            </fieldset>
          ))}
        </div>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => setRows((rs) => [...rs, { ...EMPTY_ROW }])}>
          Adicionar faixa
        </Button>
      </Card>

      {error && <Alert tone="bad">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar nova versão"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
