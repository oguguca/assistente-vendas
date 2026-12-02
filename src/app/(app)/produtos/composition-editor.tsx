"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, Button, DecimalInput, Select } from "@/components/ui";
import { formatBRL, parseDecimal } from "@/lib/format";
import type { SupplyKind } from "@/lib/types";
import { saveComposition } from "./actions";

interface SupplyOption {
  id: string;
  name: string;
  unit: string;
  unit_cost: number;
  kind: SupplyKind;
}

interface ProductOption {
  id: string;
  name: string;
  productionCost: number;
}

type SupplyRow = { supply_id: string; role: SupplyKind; qty: string };
type KitRow = { product_id: string; qty: string };

export function CompositionEditor({
  productId,
  isKit,
  perSheet = false,
  supplies,
  products,
  initialSupplies,
  initialKitItems,
}: {
  productId: string;
  isKit: boolean;
  perSheet?: boolean;
  supplies: SupplyOption[];
  products: ProductOption[];
  initialSupplies: { supply_id: string; role: SupplyKind; qty: number }[];
  initialKitItems: { product_id: string; qty: number }[];
}) {
  const [rows, setRows] = useState<SupplyRow[]>(
    initialSupplies.map((r) => ({ ...r, qty: String(r.qty).replace(".", ",") })),
  );
  const [kitRows, setKitRows] = useState<KitRow[]>(initialKitItems.map((r) => ({ ...r, qty: String(r.qty) })));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const costOf = (role: SupplyKind) =>
    rows
      .filter((r) => r.role === role)
      .reduce((s, r) => s + (supplies.find((x) => x.id === r.supply_id)?.unit_cost ?? 0) * (parseDecimal(r.qty) ?? 0), 0);
  const kitCost = kitRows.reduce(
    (s, r) => s + (products.find((p) => p.id === r.product_id)?.productionCost ?? 0) * (parseDecimal(r.qty) ?? 0),
    0,
  );

  function save() {
    setMsg(null);
    const payload = {
      supplies: rows
        .filter((r) => r.supply_id)
        .map((r) => ({ supply_id: r.supply_id, role: r.role, qty: parseDecimal(r.qty) ?? 0 })),
      kitItems: kitRows
        .filter((r) => r.product_id)
        .map((r) => ({ product_id: r.product_id, qty: Math.trunc(parseDecimal(r.qty) ?? 0) })),
    };
    if (payload.supplies.some((s) => s.qty <= 0) || payload.kitItems.some((k) => k.qty <= 0)) {
      setMsg({ ok: false, text: "Todas as quantidades devem ser maiores que zero." });
      return;
    }
    start(async () => {
      const res = await saveComposition(productId, payload);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Salvo." } : { ok: false, text: res.error });
    });
  }

  function section(role: SupplyKind, title: string, hint: string) {
    const options = supplies.filter((s) => s.kind === role);
    return (
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mb-2 text-xs text-muted">{hint}</p>
        {options.length === 0 && (
          <p className="mb-2 text-xs text-warn">
            Nenhum insumo deste tipo cadastrado.{" "}
            <Link href="/insumos/novo" className="underline">
              Adicionar insumo
            </Link>
          </p>
        )}
        <div className="space-y-2">
          {rows.map((r, i) =>
            r.role !== role ? null : (
              <div key={i} className="grid grid-cols-[1fr_110px_auto] items-center gap-2">
                <Select
                  aria-label="Insumo"
                  value={r.supply_id}
                  onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, supply_id: e.target.value } : x)))}
                >
                  <option value="">Escolha...</option>
                  {options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.unit})
                    </option>
                  ))}
                </Select>
                <DecimalInput
                  aria-label="Quantidade por unidade"
                  title={supplies.find((x) => x.id === r.supply_id)?.unit ?? ""}
                  value={r.qty}
                  onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                />
                <Button type="button" variant="ghost" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                  Remover
                </Button>
              </div>
            ),
          )}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <Button type="button" variant="secondary" onClick={() => setRows((rs) => [...rs, { supply_id: "", role, qty: "1" }])}>
            Adicionar insumo
          </Button>
          <span className="num text-sm">{formatBRL(costOf(role))}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isKit && (
        <div>
          <h3 className="text-sm font-semibold">Produtos dentro do kit</h3>
          <p className="mb-2 text-xs text-muted">Ex.: 3 × Cartela A5. A embalagem usada é só a do kit (abaixo).</p>
          <div className="space-y-2">
            {kitRows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_110px_auto] items-center gap-2">
                <Select
                  aria-label="Produto"
                  value={r.product_id}
                  onChange={(e) => setKitRows((rs) => rs.map((x, j) => (j === i ? { ...x, product_id: e.target.value } : x)))}
                >
                  <option value="">Escolha...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <DecimalInput
                  aria-label="Quantidade"
                  value={r.qty}
                  onChange={(e) => setKitRows((rs) => rs.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                />
                <Button type="button" variant="ghost" onClick={() => setKitRows((rs) => rs.filter((_, j) => j !== i))}>
                  Remover
                </Button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <Button type="button" variant="secondary" onClick={() => setKitRows((rs) => [...rs, { product_id: "", qty: "1" }])}>
              Adicionar produto
            </Button>
            <span className="num text-sm">{formatBRL(kitCost)}</span>
          </div>
        </div>
      )}
      {section(
        "producao",
        isKit ? "Algo a mais só do kit (opcional)" : perSheet ? "Insumos para fazer 1 folha" : "Insumos para fazer 1 unidade",
        isKit
          ? "Ex.: cinta ou etiqueta do kit."
          : perSheet
            ? "Quanto de cada insumo vai em UMA folha impressa. Ex.: 1 folha de vinil, 1 de laminação, 0,5 ml de tinta."
            : "Quanto de cada insumo vai em UMA unidade. Ex.: 0,5 folha.",
      )}
      {section("embalagem", "Embalagem de cada envio", "Envelope, papelão, etiqueta, fita...")}
      {msg && <Alert tone={msg.ok ? "ok" : "bad"}>{msg.text}</Alert>}
      <Button type="button" onClick={save} disabled={pending}>
        {pending ? "Salvando..." : "Salvar"}
      </Button>
    </div>
  );
}
