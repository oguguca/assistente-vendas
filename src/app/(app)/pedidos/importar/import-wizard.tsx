"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Select, Table } from "@/components/ui";
import { IMPORT_FIELDS, type FieldKey, type Mapping } from "@/lib/orders/import";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";
import { confirmImport, previewImport, type ImportSummary, type PreviewResult } from "../actions";

export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [marketplace, setMarketplace] = useState<Marketplace>("shopee");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [applyStock, setApplyStock] = useState(false);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const [pending, start] = useTransition();

  function readFile() {
    if (!file) return;
    setResult(null);
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await previewImport(fd);
      setPreview(res);
      setMapping(res.mapping ?? {});
    });
  }

  function runImport() {
    if (!file || !preview?.ok) return;
    const fd = new FormData();
    fd.set("file", file);
    fd.set("marketplace", marketplace);
    fd.set("mapping", JSON.stringify(mapping));
    fd.set("headerRow", String(preview.headerRow ?? 0));
    if (applyStock) fd.set("applyStock", "on");
    start(async () => setResult(await confirmImport(fd)));
  }

  const missingRequired = IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === undefined);

  return (
    <div className="space-y-6">
      <Card title="1. Arquivo">
        <div className="grid gap-4 sm:grid-cols-[200px_1fr_auto]">
          <Field label="Marketplace">
            <Select value={marketplace} onChange={(e) => setMarketplace(e.target.value as Marketplace)}>
              {MARKETPLACES.map((m) => (
                <option key={m} value={m}>
                  {MARKETPLACE_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Relatório (.csv ou .xlsx)">
            <input
              type="file"
              accept=".csv,.xlsx,.txt"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setResult(null);
              }}
              className="block min-h-10 w-full text-sm"
            />
          </Field>
          <div className="flex items-end">
            <Button type="button" onClick={readFile} disabled={!file || pending}>
              {pending && !preview ? "Lendo..." : "Ler arquivo"}
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          Use o relatório de pedidos ou o relatório financeiro (renda / extrato) de cada central. Com o relatório financeiro o
          sistema compara a taxa cobrada com a prevista.
        </p>
      </Card>

      {preview && !preview.ok && <Alert tone="bad">{preview.error}</Alert>}

      {preview?.ok && preview.headers && (
        <Card title={`2. Confira as colunas (${preview.totalRows} linhas)`}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {IMPORT_FIELDS.map((f) => (
              <Field key={f.key} label={`${f.label}${f.required ? " *" : ""}`}>
                <Select
                  value={mapping[f.key] ?? ""}
                  onChange={(e) =>
                    setMapping((m) => {
                      const next = { ...m };
                      if (e.target.value === "") delete next[f.key as FieldKey];
                      else next[f.key as FieldKey] = Number(e.target.value);
                      return next;
                    })
                  }
                >
                  <option value="">— não usar —</option>
                  {preview.headers!.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `(coluna ${i + 1})`}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>

          <h3 className="mb-2 mt-6 text-sm font-semibold">Primeiras linhas</h3>
          <Table>
            <thead>
              <tr>
                {preview.headers.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.sample!.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className="max-w-48 truncate text-xs">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>

          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={applyStock} onChange={(e) => setApplyStock(e.target.checked)} className="mt-0.5 h-4 w-4" />
            <span>
              Dar baixa no estoque dos pedidos que já estão enviados/entregues.
              <span className="block text-xs text-muted">Deixe desmarcado ao importar pedidos antigos (histórico).</span>
            </span>
          </label>

          {missingRequired.length > 0 && (
            <div className="mt-3">
              <Alert tone="warn">Escolha a coluna de: {missingRequired.map((f) => f.label).join(", ")}.</Alert>
            </div>
          )}
          <Button type="button" className="mt-4" onClick={runImport} disabled={pending || missingRequired.length > 0}>
            {pending ? "Importando..." : "Importar pedidos"}
          </Button>
        </Card>
      )}

      {result && !result.ok && <Alert tone="bad">{result.error}</Alert>}
      {result?.ok && (
        <Alert tone="ok" title="Importação concluída">
          <p>
            {result.created} pedido(s) novo(s), {result.updated} atualizado(s).
            {result.flagged ? ` ${result.flagged} com taxa divergente.` : ""}
          </p>
          {result.unmatchedSkus && result.unmatchedSkus.length > 0 && (
            <p className="mt-1">
              SKUs sem produto cadastrado: {result.unmatchedSkus.join(", ")}. Cadastre o produto com o mesmo SKU (ou o vínculo do
              anúncio) e importe de novo.
            </p>
          )}
          {result.skipped && result.skipped.length > 0 && (
            <p className="mt-1">
              Linhas ignoradas: {result.skipped.slice(0, 10).map((s) => `${s.line} (${s.reason})`).join("; ")}
              {result.skipped.length > 10 && "..."}
            </p>
          )}
          <Link href="/pedidos" className="mt-2 inline-block underline">
            Ver pedidos
          </Link>
        </Alert>
      )}
    </div>
  );
}
