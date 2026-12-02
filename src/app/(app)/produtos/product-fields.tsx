import { DecimalInput, Field, Input, Select, Textarea } from "@/components/ui";
import type { Product } from "@/lib/types";

const LOGISTIC_TYPES = [
  { v: "drop_off", l: "Levo na agência (drop_off)" },
  { v: "xd_drop_off", l: "Mercado Envios Places (xd_drop_off)" },
  { v: "cross_docking", l: "Coleta (cross_docking)" },
  { v: "fulfillment", l: "Full (fulfillment)" },
  { v: "self_service", l: "Flex (self_service)" },
];

const SHIPPING_MODES = [
  { v: "me2", l: "Mercado Envios (me2)" },
  { v: "me1", l: "Mercado Envios 1 (me1)" },
  { v: "custom", l: "Personalizado (custom)" },
  { v: "not_specified", l: "Não especificado" },
];

export function ProductFields({ p, isKit }: { p?: Product; isKit: boolean }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <Field label={isKit ? "Nome do kit" : "Nome do produto"}>
          <Input name="name" defaultValue={p?.name} required placeholder={isKit ? "Ex.: Kit 3 cartelas A5" : "Ex.: Cartela de adesivos A5"} />
        </Field>
        <Field label="Código (SKU)" hint="Use o mesmo código no anúncio.">
          <Input name="sku" defaultValue={p?.sku} required className="uppercase" placeholder="CART-A5" />
        </Field>
      </div>
      <Field label="Descrição (opcional)">
        <Textarea name="description" defaultValue={p?.description ?? ""} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isKit ? "Minutos para montar o kit" : "Minutos para fazer 1 unidade"}>
          <DecimalInput name="production_minutes" defaultValue={p?.production_minutes ?? 0} />
        </Field>
        <Field label="Perda (%)" hint="Material que estraga ou sobra. Ex.: 8">
          <DecimalInput name="loss_pct" defaultValue={p?.loss_pct ?? 0} />
        </Field>
        {!isKit && (
          <>
            <Field label="Unidades prontas em estoque">
              <DecimalInput name="stock" defaultValue={p?.stock ?? 0} />
            </Field>
            <Field label="Avisar quando ficar abaixo de">
              <DecimalInput name="min_stock" defaultValue={p?.min_stock ?? 0} />
            </Field>
          </>
        )}
      </div>
      {isKit && (
        <>
          <input type="hidden" name="stock" value={p?.stock ?? 0} />
          <input type="hidden" name="min_stock" value={p?.min_stock ?? 0} />
        </>
      )}

      <label className="flex items-start gap-2 rounded-md border border-line bg-stone-50 p-3 text-sm">
        <input type="checkbox" name="original_art" defaultChecked={p?.original_art ?? true} className="mt-0.5 h-4 w-4" />
        <span>
          <strong>Arte própria ou genérica.</strong> Sem marcas, personagens, artistas ou times sem licença (os marketplaces removem o
          anúncio e podem suspender a loja).
        </span>
      </label>

      <details className="rounded-md border border-line p-3 text-sm">
        <summary className="cursor-pointer font-medium">Opções avançadas (Mercado Livre, frete e categorias)</summary>
        <div className="mt-4 space-y-4">
          <p className="text-xs text-muted">Só precisa preencher se for vender no Mercado Livre com frete grátis ou usar a API.</p>
          <div className="grid gap-4 sm:grid-cols-4">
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
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria Mercado Livre (ID)" hint="Ex.: MLB1234. Usada para pegar a taxa oficial.">
              <Input name="ml_category_id" defaultValue={p?.ml_category_id ?? ""} placeholder="MLB..." className="uppercase" />
            </Field>
            <Field label="Tipo de anúncio Mercado Livre">
              <Select name="ml_listing_type" defaultValue={p?.ml_listing_type ?? "gold_special"}>
                <option value="gold_special">Clássico</option>
                <option value="gold_pro">Premium</option>
              </Select>
            </Field>
            <Field label="Como envia no Mercado Livre">
              <Select name="ml_logistic_type" defaultValue={p?.ml_logistic_type ?? "drop_off"}>
                {LOGISTIC_TYPES.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Modo de envio Mercado Livre">
              <Select name="ml_shipping_mode" defaultValue={p?.ml_shipping_mode ?? "me2"}>
                {SHIPPING_MODES.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Frete grátis que você paga no ML (estimativa, R$)" hint="Usado só sem a API conectada.">
              <DecimalInput name="ml_shipping_cost_manual" defaultValue={p?.ml_shipping_cost_manual ?? 0} />
            </Field>
            <Field label="Categoria Shopee (anotação)">
              <Input name="category_shopee" defaultValue={p?.category_shopee ?? ""} />
            </Field>
            <Field label="Categoria TikTok Shop (anotação)">
              <Input name="category_tiktok" defaultValue={p?.category_tiktok ?? ""} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="active" defaultChecked={p?.active ?? true} className="h-4 w-4" /> Ativo (aparece nos preços)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="is_example" defaultChecked={p?.is_example ?? false} className="h-4 w-4" /> Dado de exemplo
            </label>
          </div>
        </div>
      </details>
    </div>
  );
}
