import { parseDecimal, round2 } from "../format";
import type { Marketplace } from "../types";
import type { NormalizedOrder, OrderStatus } from "./types";

/**
 * Importação de relatórios (CSV/Excel) baixados das centrais dos marketplaces.
 * Os nomes das colunas mudam com frequência, então o sistema tenta reconhecer
 * cada coluna por sinônimos e deixa o usuário corrigir o mapeamento.
 */

export type FieldKey =
  | "external_id"
  | "order_date"
  | "status"
  | "buyer"
  | "sku"
  | "item_id"
  | "title"
  | "qty"
  | "unit_price"
  | "line_total"
  | "seller_discount"
  | "fee_commission"
  | "fee_service"
  | "fee_transaction"
  | "fee_fixed"
  | "fee_affiliate"
  | "fee_total"
  | "shipping_seller"
  | "net_received";

export const IMPORT_FIELDS: { key: FieldKey; label: string; required?: boolean; synonyms: string[] }[] = [
  { key: "external_id", label: "Nº do pedido", required: true, synonyms: ["id do pedido", "n.o de venda", "no de venda", "n de venda", "numero de venda", "order id", "numero do pedido", "pedido"] },
  { key: "order_date", label: "Data do pedido", required: true, synonyms: ["data de criacao do pedido", "data da venda", "created time", "order created time", "data do pedido", "data"] },
  { key: "status", label: "Status", synonyms: ["status do pedido", "order status", "estado", "status"] },
  { key: "buyer", label: "Comprador", synonyms: ["nome de usuario (comprador)", "comprador", "buyer username", "buyer"] },
  { key: "sku", label: "SKU", synonyms: ["numero de referencia sku", "sku de referencia", "seller sku", "sku do vendedor", "codigo sku", "sku"] },
  { key: "item_id", label: "ID do anúncio", synonyms: ["# de anuncio", "id do anuncio", "item id", "product id", "id do produto"] },
  { key: "title", label: "Produto", synonyms: ["nome do produto", "titulo do anuncio", "product name", "produto"] },
  { key: "qty", label: "Quantidade", synonyms: ["quantidade", "unidades", "quantity", "qtd"] },
  { key: "unit_price", label: "Preço unitário", synonyms: ["preco acordado", "preco unitario de venda do anuncio (brl)", "preco unitario de venda do anuncio", "preco unitario", "unit price", "sku unit original price"] },
  { key: "line_total", label: "Total do item", synonyms: ["subtotal do produto", "sku subtotal after discount", "receita por produtos (brl)", "receita por produtos", "valor total do item"] },
  { key: "seller_discount", label: "Desconto do vendedor", synonyms: ["desconto do vendedor", "sku seller discount", "cupom do vendedor", "seller discount"] },
  { key: "fee_commission", label: "Comissão", synonyms: ["taxa de comissao", "tarifa de venda e impostos (brl)", "tarifa de venda e impostos", "tarifa de venda", "platform commission fee", "comissao"] },
  { key: "fee_service", label: "Taxa de serviço / programa de envio", synonyms: ["taxa de servico", "sfp service fee", "shipping fee program", "taxa do programa de envio"] },
  { key: "fee_transaction", label: "Taxa de transação", synonyms: ["taxa de transacao", "transaction fee"] },
  { key: "fee_fixed", label: "Taxa fixa", synonyms: ["taxa fixa", "custo fixo", "fixed fee"] },
  { key: "fee_affiliate", label: "Comissão de afiliado", synonyms: ["comissao de afiliado", "affiliate commission", "taxa de afiliados"] },
  { key: "fee_total", label: "Total de taxas", synonyms: ["total de taxas", "tarifas totais", "total fees"] },
  { key: "shipping_seller", label: "Frete pago pelo vendedor", synonyms: ["tarifas de envio (brl)", "tarifas de envio", "frete pago pelo vendedor", "shipping fee paid by seller", "custo de envio"] },
  { key: "net_received", label: "Valor líquido recebido", synonyms: ["valor total liberado", "total settlement amount", "total (brl)", "valor liquido", "valor a receber", "total liberado"] },
];

export type Mapping = Partial<Record<FieldKey, number>>;

export function normalizeHeader(h: unknown): string {
  return String(h ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/º|°/g, "o")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Sugere o mapeamento coluna → campo. Correspondência exata vence "contém". */
export function autoMap(headers: unknown[]): Mapping {
  const norm = headers.map(normalizeHeader);
  const mapping: Mapping = {};
  const used = new Set<number>();
  type Cand = { key: FieldKey; col: number; score: number };
  const cands: Cand[] = [];
  for (const f of IMPORT_FIELDS) {
    norm.forEach((h, col) => {
      if (!h) return;
      for (const syn of f.synonyms) {
        if (h === syn) cands.push({ key: f.key, col, score: 1000 + syn.length });
        else if (syn.length >= 4 && h.includes(syn)) cands.push({ key: f.key, col, score: syn.length });
      }
    });
  }
  cands.sort((a, b) => b.score - a.score);
  for (const c of cands) {
    if (mapping[c.key] !== undefined || used.has(c.col)) continue;
    mapping[c.key] = c.col;
    used.add(c.col);
  }
  return mapping;
}

/** Linha de cabeçalho: a primeira (entre as 20 primeiras) que reconhece o nº do pedido e mais 2 campos. */
export function findHeaderRow(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const m = autoMap(rows[i]);
    if (m.external_id !== undefined && Object.keys(m).length >= 3) return i;
  }
  return 0;
}

const STATUS_WORDS: [RegExp, OrderStatus][] = [
  [/cancel|nao pago|unpaid/, "cancelado"],
  [/devol|reembols|return|refund/, "devolvido"],
  [/conclu|entregue|delivered|completed/, "entregue"],
  [/a enviar|pronto para envio|aguardando|awaiting|to ship|processando|preparando|^pago/, "a_produzir"],
  [/envi|a caminho|shipped|in transit|transito/, "enviado"],
];

export function mapStatus(raw: unknown): OrderStatus | null {
  const s = normalizeHeader(raw);
  if (!s) return null;
  for (const [re, st] of STATUS_WORDS) if (re.test(s)) return st;
  return null;
}

/** Datas: Date, serial do Excel, "dd/mm/aaaa hh:mm", "aaaa-mm-dd hh:mm:ss" (horário de Brasília). */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString();
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const ms = Math.round((v - 25569) * 86_400_000);
    return new Date(ms + 3 * 3_600_000).toISOString();
  }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const [, d, mo, y, h = "0", mi = "0", se = "0"] = m;
    return new Date(`${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${mi}:${se.padStart(2, "0")}-03:00`).toISOString();
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?/);
  if (m) {
    const [, y, mo, d, h = "00", mi = "00", se = "00", tz] = m;
    const zone = tz ? (tz === "Z" ? "Z" : tz.length === 5 ? `${tz.slice(0, 3)}:${tz.slice(3)}` : tz) : "-03:00";
    const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}${zone}`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  // "1 de dezembro de 2026 10:30" (relatório do Mercado Livre)
  const months = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const n = normalizeHeader(s);
  m = n.match(/^(\d{1,2}) de ([a-z]+) de (\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m && months.includes(m[2])) {
    const mo = String(months.indexOf(m[2]) + 1).padStart(2, "0");
    return new Date(`${m[3]}-${mo}-${m[1].padStart(2, "0")}T${(m[4] ?? "0").padStart(2, "0")}:${m[5] ?? "00"}:00-03:00`).toISOString();
  }
  return null;
}

function cell(row: unknown[], mapping: Mapping, key: FieldKey): unknown {
  const col = mapping[key];
  return col === undefined ? undefined : row[col];
}

function money(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v === "number") return v;
  return parseDecimal(String(v));
}

function text(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
}

/**
 * Valores do pedido (taxas, frete, líquido) às vezes se repetem em cada linha de item.
 * Se todas as linhas do pedido trazem o mesmo valor, conta uma vez; senão, soma.
 */
function orderLevel(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  const allSame = present.every((v) => v === present[0]);
  return round2(allSame && present.length > 1 ? present[0] : present.reduce((s, v) => s + v, 0));
}

export interface ImportResult {
  orders: NormalizedOrder[];
  skipped: { line: number; reason: string }[];
}

const FEE_KEYS: FieldKey[] = ["fee_commission", "fee_service", "fee_transaction", "fee_fixed", "fee_affiliate"];

export function rowsToOrders(marketplace: Marketplace, rows: unknown[][], headerRow: number, mapping: Mapping): ImportResult {
  if (mapping.external_id === undefined) throw new Error("Escolha a coluna do número do pedido.");
  if (mapping.order_date === undefined) throw new Error("Escolha a coluna da data do pedido.");
  const skipped: ImportResult["skipped"] = [];
  const groups = new Map<string, { row: unknown[]; line: number }[]>();

  rows.slice(headerRow + 1).forEach((row, i) => {
    const line = headerRow + i + 2;
    if (!row || row.every((c) => c === null || c === undefined || String(c).trim() === "")) return;
    const id = text(cell(row, mapping, "external_id"));
    if (!id) {
      skipped.push({ line, reason: "sem número do pedido" });
      return;
    }
    const list = groups.get(id) ?? [];
    list.push({ row, line });
    groups.set(id, list);
  });

  const orders: NormalizedOrder[] = [];
  for (const [external_id, lines] of groups) {
    const first = lines[0].row;
    const date = parseDate(cell(first, mapping, "order_date"));
    if (!date) {
      skipped.push({ line: lines[0].line, reason: `data inválida no pedido ${external_id}` });
      continue;
    }
    const items = lines
      .map(({ row }) => {
        const qty = Math.max(1, Math.round(money(cell(row, mapping, "qty")) ?? 1));
        const lineTotal = money(cell(row, mapping, "line_total"));
        const unit = money(cell(row, mapping, "unit_price"));
        const discount = Math.abs(money(cell(row, mapping, "seller_discount")) ?? 0);
        const unitPrice = lineTotal !== null ? lineTotal / qty : unit !== null ? unit - discount / qty : 0;
        return {
          sku: text(cell(row, mapping, "sku")),
          external_item_id: text(cell(row, mapping, "item_id")),
          title: text(cell(row, mapping, "title")),
          qty,
          unit_price: round2(unitPrice),
        };
      })
      .filter((it) => it.sku || it.external_item_id || it.title);

    const col = (k: FieldKey) => orderLevel(lines.map(({ row }) => money(cell(row, mapping, k))));
    const detail: Record<string, number> = {};
    for (const k of FEE_KEYS) {
      const v = col(k);
      if (v !== null && v !== 0) detail[k] = round2(Math.abs(v));
    }
    const total = col("fee_total");
    const feeActual =
      total !== null ? round2(Math.abs(total)) : Object.keys(detail).length ? round2(Object.values(detail).reduce((s, v) => s + v, 0)) : null;
    const shipping = col("shipping_seller");

    orders.push({
      marketplace,
      external_id,
      order_date: date,
      status: mapStatus(cell(first, mapping, "status")),
      buyer_name: text(cell(first, mapping, "buyer")),
      items,
      items_total: round2(items.reduce((s, it) => s + it.unit_price * it.qty, 0)),
      seller_discount: round2(Math.abs(col("seller_discount") ?? 0)),
      fee_actual: feeActual,
      fee_actual_detail: Object.keys(detail).length ? detail : null,
      shipping_seller_actual: shipping === null ? null : round2(Math.abs(shipping)),
      net_received: col("net_received"),
      raw: lines.map((l) => l.row),
    });
  }
  return { orders, skipped };
}
