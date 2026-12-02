import { DecimalInput, Field, Input, Select, Textarea } from "@/components/ui";
import type { Product } from "@/lib/types";

const LOGISTIC_TYPES = [
  { v: "drop_off", l: "Agência / ponto de coleta (drop_off)" },
  { v: "xd_drop_off", l: "Mercado Envios Places (xd_drop_off)" },
  { v: "cross_docking", l: "Coleta (cross_docking)" },
  { v: "fulfillment", l: "Full (fulfillment)" },
  { v: "self_service", l: "Flex (self_service)" },
];

const SHIPPING_MODES = [
  { v: "me2", l: "Mercado Envios 2 (me2)" },
  { v: "me1", l: "Mercado Envios 1 (me1)" },
  { v: "custom", l: "Personalizado (custom)" },
  { v: "not_specified", l: "Não especificado" },
];

export function ProductFields({ p, isKit }: { p?: Product; isKit: boolean }) {
  return (
    <div className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Dados</legend>
        <Field label="Nome" className="sm:col-span-2">
          <Input name="name" defaultValue={p?.name} required />
        </Field>
        <Field label="SKU" hint="Código único. Use o mesmo SKU nos anúncios para ligar os pedidos ao produto.">
          <Input name="sku" defaultValue={p?.sku} required className="uppercase" />
        </Field>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="active" defaultChecked={p?.active ?? true} className="h-4 w-4" /> Ativo
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="is_example" defaultChecked={p?.is_example ?? false} className="h-4 w-4" /> Dado de exemplo
          </label>
        </div>
        <Field label="Descrição" className="sm:col-span-2">
          <Textarea name="description" defaultValue={p?.description ?? ""} />
        </Field>
        <label className="flex items-start gap-2 rounded-md border border-line bg-stone-50 p-3 text-sm sm:col-span-2">
          <input type="checkbox" name="original_art" defaultChecked={p?.original_art ?? true} className="mt-0.5 h-4 w-4" />
          <span>
            <strong>Arte própria ou genérica.</strong> Não usa marcas, logos, nomes ou imagens de artistas, bandas, personagens, times ou
            empresas sem licença — os marketplaces removem esses anúncios e podem suspender a loja.
          </span>
        </label>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Produção</legend>
        <Field label={isKit ? "Minutos de montagem do kit" : "Tempo de produção (min por unidade)"}>
          <DecimalInput name="production_minutes" defaultValue={p?.production_minutes ?? 0} />
        </Field>
        <Field label="% de perda" hint="Sobre insumos + mão de obra.">
          <DecimalInput name="loss_pct" defaultValue={p?.loss_pct ?? 0} />
        </Field>
        <div />
        <Field label="Estoque (unidades prontas)">
          <DecimalInput name="stock" defaultValue={p?.stock ?? 0} />
        </Field>
        <Field label="Estoque mínimo">
          <DecimalInput name="min_stock" defaultValue={p?.min_stock ?? 0} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-4">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Embalagem de envio</legend>
        <Field label="Peso com embalagem (g)">
          <DecimalInput name="weight_g" defaultValue={p?.weight_g ?? 0} />
        </Field>
        <Field label="Comprimento (cm)">
          <DecimalInput name="pkg_length_cm" defaultValue={p?.pkg_length_cm ?? 0} />
        </Field>
        <Field label="Largura (cm)">
          <DecimalInput name="pkg_width_cm" defaultValue={p?.pkg_width_cm ?? 0} />
        </Field>
        <Field label="Altura (cm)">
          <DecimalInput name="pkg_height_cm" defaultValue={p?.pkg_height_cm ?? 0} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Marketplaces</legend>
        <Field label="Categoria Shopee">
          <Input name="category_shopee" defaultValue={p?.category_shopee ?? ""} />
        </Field>
        <Field label="Categoria TikTok Shop">
          <Input name="category_tiktok" defaultValue={p?.category_tiktok ?? ""} />
        </Field>
        <Field label="Categoria Mercado Livre (ID)" hint="Ex.: MLB1234. Necessária para consultar a API oficial de custos.">
          <Input name="ml_category_id" defaultValue={p?.ml_category_id ?? ""} placeholder="MLB..." className="uppercase" />
        </Field>
        <Field label="Tipo de anúncio Mercado Livre">
          <Select name="ml_listing_type" defaultValue={p?.ml_listing_type ?? "gold_special"}>
            <option value="gold_special">Clássico (gold_special)</option>
            <option value="gold_pro">Premium (gold_pro)</option>
          </Select>
        </Field>
        <Field label="Logística Mercado Livre (logistic_type)">
          <Select name="ml_logistic_type" defaultValue={p?.ml_logistic_type ?? "drop_off"}>
            {LOGISTIC_TYPES.map((o) => (
              <option key={o.v} value={o.v}>
                {o.l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Modo de envio Mercado Livre (shipping_mode)">
          <Select name="ml_shipping_mode" defaultValue={p?.ml_shipping_mode ?? "me2"}>
            {SHIPPING_MODES.map((o) => (
              <option key={o.v} value={o.v}>
                {o.l}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Frete pago pelo vendedor no ML — estimativa manual (R$)"
          hint="Usado só quando a API de envio não está conectada, para preços com frete grátis."
        >
          <DecimalInput name="ml_shipping_cost_manual" defaultValue={p?.ml_shipping_cost_manual ?? 0} />
        </Field>
      </fieldset>
    </div>
  );
}
