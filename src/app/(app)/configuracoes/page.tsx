import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { Badge, Card, DecimalInput, Field, Input, PageHeader, Select } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadFixedCosts, loadSettings } from "@/lib/data";
import { sql } from "@/lib/db";
import { formatBRL } from "@/lib/format";
import { addFixedCost, deleteFixedCost, saveSettings, updateFixedCost } from "./actions";
import { ClearExamples } from "./clear-examples";

export const metadata = { title: "Configurações" };

export default async function ConfiguracoesPage() {
  const user = await requireUser();
  const [s, fixedCosts, examples] = await Promise.all([
    loadSettings(),
    loadFixedCosts(),
    sql<{ n: number }>(
      "select ((select count(*) from products where is_example) + (select count(*) from supplies where is_example) + (select count(*) from fixed_costs where is_example))::int as n",
    ),
  ]);
  const fixedTotal = fixedCosts.reduce((t, c) => t + Number(c.monthly_amount), 0);
  const perOrder = fixedTotal / Math.max(1, s.estimated_orders_month);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" subtitle="Valores usados para calcular custo, preço e lucro de todos os produtos." />

      <Card title="Como calcular o preço">
        <ActionForm action={saveSettings} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quanto você quer lucrar (%)" hint="Margem de lucro sobre o preço de venda.">
              <DecimalInput name="desired_margin_pct" defaultValue={s.desired_margin_pct} />
            </Field>
            <Field label="Valor da sua hora de trabalho (R$)">
              <DecimalInput name="hourly_rate" defaultValue={s.hourly_rate} />
            </Field>
            <Field label="Como paga imposto">
              <Select name="tax_mode" defaultValue={s.tax_mode}>
                <option value="mei_fixed">MEI (valor fixo por mês)</option>
                <option value="percent">% sobre cada venda (Simples etc.)</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="MEI por mês (R$)">
                <DecimalInput name="mei_monthly" defaultValue={s.mei_monthly} />
              </Field>
              <Field label="Imposto (%)">
                <DecimalInput name="tax_percent" defaultValue={s.tax_percent} />
              </Field>
            </div>
            <Field label="Quantos pedidos você espera por mês" hint={`Divide os custos fixos: ${formatBRL(perOrder)} por pedido hoje.`}>
              <DecimalInput name="estimated_orders_month" defaultValue={s.estimated_orders_month} />
            </Field>
            <Field label="Preço terminado em">
              <Select name="price_ending" defaultValue={s.price_ending}>
                <option value="90">,90</option>
                <option value="99">,99</option>
              </Select>
            </Field>
          </div>

          <details className="rounded-xl p-3 text-sm ring-1 ring-line">
            <summary className="cursor-pointer font-medium">Mais opções (proteções, alertas e marketplaces)</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Margem de segurança (%)" hint="Folga extra caso as taxas mudem. Recomendado: 2">
                <DecimalInput name="safety_margin_pct" defaultValue={s.safety_margin_pct} />
              </Field>
              <Field label="Reserva para devoluções (%)" hint="Sobre custo + embalagem.">
                <DecimalInput name="returns_reserve_pct" defaultValue={s.returns_reserve_pct} />
              </Field>
              <Field label="Sugerir kit acima de (%)" hint="Quando taxa fixa + embalagem pesam mais que isso no preço.">
                <DecimalInput name="low_margin_kit_pct" defaultValue={s.low_margin_kit_pct} />
              </Field>
              <Field label="Lembrar de conferir as taxas a cada (dias)">
                <DecimalInput name="fee_check_max_days" defaultValue={s.fee_check_max_days} />
              </Field>
              <Field label="Avisar diferença de taxa acima de (R$)">
                <DecimalInput name="diff_alert_abs" defaultValue={s.diff_alert_abs} />
              </Field>
              <Field label="ou acima de (%)">
                <DecimalInput name="diff_alert_pct" defaultValue={s.diff_alert_pct} />
              </Field>
              <Field label="Shopee: você vende como">
                <Select name="shopee_seller_type" defaultValue={s.shopee_seller_type}>
                  <option value="cnpj">CNPJ</option>
                  <option value="cpf">CPF</option>
                </Select>
              </Field>
              <label className="flex items-end gap-2 pb-2">
                <input type="checkbox" name="shopee_cpf_high_volume" defaultChecked={s.shopee_cpf_high_volume} className="h-4 w-4" />
                Shopee CPF com mais de 450 pedidos em 90 dias
              </label>
              <Field label="Shopee: comissão de afiliados (%)" hint="Deixe 0 se não usa.">
                <DecimalInput name="shopee_affiliate_pct" defaultValue={s.shopee_affiliate_pct} />
              </Field>
              <Field label="TikTok: comissão de afiliado/criador (%)" hint="Deixe 0 se não usa.">
                <DecimalInput name="tiktok_affiliate_pct" defaultValue={s.tiktok_affiliate_pct} />
              </Field>
              <Field label="TikTok: comissão zero de novo vendedor — início">
                <Input type="date" name="tiktok_zero_commission_start" defaultValue={s.tiktok_zero_commission_start ?? ""} />
              </Field>
              <Field label="TikTok: comissão zero — fim">
                <Input type="date" name="tiktok_zero_commission_end" defaultValue={s.tiktok_zero_commission_end ?? ""} />
              </Field>
            </div>
          </details>
        </ActionForm>
      </Card>

      <Card title={`Custos fixos do mês — total ${formatBRL(fixedTotal)}`}>
        <p className="mb-3 text-sm text-muted">Contas que você paga todo mês para a loja funcionar (internet, energia, aplicativos...).</p>
        <ul className="space-y-2">
          {fixedCosts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-start gap-2 border-b border-line/60 pb-3 last:border-0 last:pb-0">
              <ActionForm action={updateFixedCost.bind(null, c.id)} submitLabel="Salvar" inline className="flex-1">
                <Field label="Nome" className="min-w-48 flex-1">
                  <Input name="name" defaultValue={c.name} required />
                </Field>
                <Field label="Por mês (R$)" className="w-32">
                  <DecimalInput name="monthly_amount" defaultValue={c.monthly_amount} required />
                </Field>
                {c.is_example && <Badge tone="warn">exemplo</Badge>}
              </ActionForm>
              <div className="pt-6">
                <DeleteButton small action={deleteFixedCost.bind(null, c.id)} confirmText={`Excluir o custo "${c.name}"?`} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-md bg-fill p-3">
          <p className="mb-2 text-sm font-medium">Adicionar custo fixo</p>
          <ActionForm action={addFixedCost} submitLabel="Adicionar">
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <Field label="Nome">
                <Input name="name" placeholder="Ex.: Internet" required />
              </Field>
              <Field label="Por mês (R$)">
                <DecimalInput name="monthly_amount" required />
              </Field>
            </div>
          </ActionForm>
        </div>
      </Card>

      {user.role === "admin" && (
        <Card title="Dados de exemplo">
          <p className="mb-3 text-sm text-muted">
            O sistema veio com uma cartela, um kit e insumos de exemplo para você ver como funciona. Quando cadastrar os seus, apague os
            exemplos.
          </p>
          <ClearExamples count={examples[0]?.n ?? 0} />
        </Card>
      )}
    </div>
  );
}
