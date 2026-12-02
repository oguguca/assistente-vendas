import { formatBRL, formatPct } from "@/lib/format";
import type { VariantPrice } from "@/lib/pricing/service";
import { MARKETPLACE_LABEL, type Marketplace } from "@/lib/types";
import { sizeLabel } from "@/lib/variants";
import { Card, Table } from "./ui";

function axes(rows: VariantPrice[]) {
  const qtys = [...new Set(rows.map((r) => r.variant.qty))];
  const sizes: { key: string; w: number | null; h: number | null }[] = [];
  for (const r of rows) {
    const key = `${r.variant.width}x${r.variant.height}`;
    if (!sizes.some((s) => s.key === key)) sizes.push({ key, w: r.variant.width, h: r.variant.height });
  }
  return { qtys, sizes };
}

function find(rows: VariantPrice[], qty: number | null, sizeKey: string) {
  return rows.find((r) => r.variant.qty === qty && `${r.variant.width}x${r.variant.height}` === sizeKey);
}

/** Tabelas de custo e de preço sugerido por variação (linhas = quantidade, colunas = tamanho). */
export function VariantGrid({ rows, markets }: { rows: VariantPrice[]; markets: Marketplace[] }) {
  const { qtys, sizes } = axes(rows);
  const head = (
    <thead>
      <tr>
        <th>Quantidade</th>
        {sizes.map((s) => (
          <th key={s.key} className="text-right">
            {s.w !== null && s.h !== null ? sizeLabel(s.w, s.h) : "Preço"}
          </th>
        ))}
      </tr>
    </thead>
  );
  const perSheetRow = sizes.some((s) => rows.find((r) => `${r.variant.width}x${r.variant.height}` === s.key)?.variant.perSheet);

  return (
    <div className="space-y-6">
      <Card title="Custo de cada variação (insumos, mão de obra, preparo e embalagem)">
        <Table>
          {head}
          <tbody>
            {perSheetRow && (
              <tr>
                <td className="text-muted">Cabem por folha</td>
                {sizes.map((s) => {
                  const v = rows.find((r) => `${r.variant.width}x${r.variant.height}` === s.key)?.variant;
                  return (
                    <td key={s.key} className="num text-right text-muted">
                      {v?.perSheet ?? "—"}
                    </td>
                  );
                })}
              </tr>
            )}
            {qtys.map((q) => (
              <tr key={String(q)}>
                <td className="font-medium">{q ?? "1"}</td>
                {sizes.map((s) => {
                  const r = find(rows, q, s.key);
                  return (
                    <td key={s.key} className="num text-right">
                      {r?.variant.warning && r.variant.production === 0 ? (
                        <span className="text-bad">não cabe</span>
                      ) : (
                        <>
                          {formatBRL(r?.variant.total)}
                          {r?.variant.sheets != null && <span className="block text-[11px] text-muted">{r.variant.sheets} folha(s)</span>}
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {markets.map((m) => (
        <Card key={m} title={`${MARKETPLACE_LABEL[m]}: preço sugerido de cada variação`}>
          <Table>
            {head}
            <tbody>
              {qtys.map((q) => (
                <tr key={String(q)}>
                  <td className="font-medium">{q ?? "1"}</td>
                  {sizes.map((s) => {
                    const p = find(rows, q, s.key)?.prices[m];
                    return (
                      <td key={s.key} className="num text-right">
                        {p?.suggested ? (
                          <>
                            <span className="font-semibold">{formatBRL(p.suggested.price)}</span>
                            <span className="block text-[11px] text-muted">
                              lucro {formatBRL(p.suggested.profit)} ({formatPct(p.suggested.marginPct)})
                            </span>
                          </>
                        ) : (
                          <span className="text-bad">inviável</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-[12px] text-muted">
            {m === "mercadolivre"
              ? "Mercado Livre: calculado pela tabela de estimativa. Confira o preço final no simulador do Mercado Livre."
              : "Calculado pela tabela de taxas vigente, com a margem desejada e a margem de segurança."}
          </p>
        </Card>
      ))}
    </div>
  );
}
