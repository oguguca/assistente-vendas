import { ActionForm } from "@/components/action-form";
import { Badge, Button, Card, DecimalInput, Field, Input, PageHeader, Select, Table } from "@/components/ui";
import { loadFixedCosts, loadSettings } from "@/lib/data";
import { formatBRL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addFixedCost, deleteFixedCost, saveSettings } from "./actions";

export const metadata = { title: "Configurações" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
      <legend className="pr-2 text-sm font-semibold uppercase tracking-wide text-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

export default async function ConfiguracoesPage() {
  const db = await createClient();
  const [s, fixedCosts] = await Promise.all([loadSettings(db), loadFixedCosts(db)]);
  const fixedTotal = fixedCosts.reduce((t, c) => t + Number(c.monthly_amount), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" subtitle="Valores usados em todos os cálculos de custo, preço e lucro." />

      <Card>
        <ActionForm action={saveSettings} className="space-y-6">
          <Section title="Imposto">
            <Field label="Tipo">
              <Select name="tax_mode" defaultValue={s.tax_mode}>
                <option value="percent">% sobre a venda (Simples etc.)</option>
                <option value="mei_fixed">Valor fixo mensal (MEI)</option>
              </Select>
            </Field>
            <Field label="Imposto (%)" hint="Usado no tipo %">
              <DecimalInput name="tax_percent" defaultValue={s.tax_percent} />
            </Field>
            <Field label="MEI por mês (R$)" hint="Usado no tipo MEI; rateado por pedido">
              <DecimalInput name="mei_monthly" defaultValue={s.mei_monthly} />
            </Field>
          </Section>

          <Section title="Custos e margens">
            <Field label="Pedidos estimados por mês" hint={`Rateio atual: ${formatBRL(fixedTotal / Math.max(1, s.estimated_orders_month))} por pedido`}>
              <DecimalInput name="estimated_orders_month" defaultValue={s.estimated_orders_month} />
            </Field>
            <Field label="Valor da hora de trabalho (R$)">
              <DecimalInput name="hourly_rate" defaultValue={s.hourly_rate} />
            </Field>
            <Field label="Margem desejada (%)" hint="Lucro sobre o preço de venda">
              <DecimalInput name="desired_margin_pct" defaultValue={s.desired_margin_pct} />
            </Field>
            <Field label="Margem de segurança (%)" hint="Somada às taxas, protege contra mudanças">
              <DecimalInput name="safety_margin_pct" defaultValue={s.safety_margin_pct} />
            </Field>
            <Field label="Reserva para devoluções (%)" hint="Sobre custo + embalagem">
              <DecimalInput name="returns_reserve_pct" defaultValue={s.returns_reserve_pct} />
            </Field>
            <Field label="Final do preço">
              <Select name="price_ending" defaultValue={s.price_ending}>
                <option value="90">,90</option>
                <option value="99">,99</option>
              </Select>
            </Field>
            <Field label="Sugerir kit acima de (%)" hint="Peso de taxa fixa + embalagem + rateio no preço">
              <DecimalInput name="low_margin_kit_pct" defaultValue={s.low_margin_kit_pct} />
            </Field>
          </Section>

          <Section title="Alertas de taxa">
            <Field label="Diferença tolerada (R$)">
              <DecimalInput name="diff_alert_abs" defaultValue={s.diff_alert_abs} />
            </Field>
            <Field label="Diferença tolerada (%)">
              <DecimalInput name="diff_alert_pct" defaultValue={s.diff_alert_pct} />
            </Field>
            <Field label="Conferir taxas a cada (dias)">
              <DecimalInput name="fee_check_max_days" defaultValue={s.fee_check_max_days} />
            </Field>
          </Section>

          <Section title="Shopee">
            <Field label="Tipo de vendedor">
              <Select name="shopee_seller_type" defaultValue={s.shopee_seller_type}>
                <option value="cnpj">CNPJ</option>
                <option value="cpf">CPF</option>
              </Select>
            </Field>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" name="shopee_cpf_high_volume" defaultChecked={s.shopee_cpf_high_volume} className="h-4 w-4" />
              CPF com mais de 450 pedidos em 90 dias
            </label>
            <Field label="Comissão de afiliados (%)" hint="Opcional. Entra no preço sugerido.">
              <DecimalInput name="shopee_affiliate_pct" defaultValue={s.shopee_affiliate_pct} />
            </Field>
          </Section>

          <Section title="TikTok Shop">
            <Field label="Comissão de afiliado/criador (%)" hint="Opcional. Entra no preço sugerido.">
              <DecimalInput name="tiktok_affiliate_pct" defaultValue={s.tiktok_affiliate_pct} />
            </Field>
            <Field label="Comissão zero: início" hint="Novos vendedores. Só vale para pedidos do período.">
              <Input type="date" name="tiktok_zero_commission_start" defaultValue={s.tiktok_zero_commission_start ?? ""} />
            </Field>
            <Field label="Comissão zero: fim">
              <Input type="date" name="tiktok_zero_commission_end" defaultValue={s.tiktok_zero_commission_end ?? ""} />
            </Field>
          </Section>
        </ActionForm>
      </Card>

      <Card title={`Custos fixos mensais — total ${formatBRL(fixedTotal)}`}>
        {fixedCosts.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>Custo</th>
                <th>Valor mensal</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {fixedCosts.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.name} {c.is_example && <Badge tone="warn">exemplo</Badge>}
                  </td>
                  <td className="num">{formatBRL(c.monthly_amount)}</td>
                  <td className="text-right">
                    <form action={deleteFixedCost.bind(null, c.id)}>
                      <Button variant="ghost" type="submit">
                        Remover
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <ActionForm action={addFixedCost} submitLabel="Adicionar custo" className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome">
              <Input name="name" placeholder="Internet, energia, assinatura..." required />
            </Field>
            <Field label="Valor mensal (R$)">
              <DecimalInput name="monthly_amount" required />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
