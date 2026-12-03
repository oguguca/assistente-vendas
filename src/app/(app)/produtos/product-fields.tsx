import { DecimalInput, Field, Input, Select, Textarea } from "@/components/ui";
import type { Marketplace, Product } from "@/lib/types";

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

const MARKET_OPTIONS: { v: Marketplace; l: string }[] = [
  { v: "shopee", l: "Shopee" },
  { v: "mercadolivre", l: "Mercado Livre" },
  { v: "tiktok", l: "TikTok Shop" },
];

export interface VariationText {
  quantities: string;
  sizes: string;
}

export function ProductFields({ p, isKit, variations }: { p?: Product; isKit: boolean; variations?: VariationText }) {
  const markets = p?.marketplaces ?? MARKET_OPTIONS.map((m) => m.v);
  const hasVariations = Boolean(variations?.quantities || variations?.sizes || p?.cost_basis === "folha");
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <Field label={isKit ? "Nome do kit" : "Nome do produto"}>
          <Input name="name" defaultValue={p?.name} required placeholder={isKit ? "Ex.: Kit 3 cartelas A5" : "Ex.: Adesivo personalizado"} />
        </Field>
        <Field label="Código (SKU)" hint="Use o mesmo código no anúncio.">
          <Input name="sku" defaultValue={p?.sku} required className="uppercase" placeholder="ADES-PERS" />
        </Field>
      </div>

      {!isKit && (
        <Field label="Tipo de produto">
          <Select name="is_custom" defaultValue={p?.is_custom ? "1" : "0"}>
            <option value="0">Pronto para enviar (faço antes e deixo em estoque)</option>
            <option value="1">Personalizado (o cliente manda a arte e eu imprimo)</option>
          </Select>
        </Field>
      )}

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-muted">Onde vou vender</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {MARKET_OPTIONS.map((m) => (
            <label key={m.v} className="flex items-center gap-2.5 text-[15px]">
              <input type="checkbox" name="marketplaces" value={m.v} defaultChecked={markets.includes(m.v)} />
              {m.l}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Descrição (opcional)">
        <Textarea name="description" defaultValue={p?.description ?? ""} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={isKit ? "Minutos para montar o kit" : "Minutos para fazer 1 unidade"}
          hint={isKit ? undefined : "Se a ficha técnica for por folha (veja abaixo), são os minutos de 1 folha."}
        >
          <DecimalInput name="production_minutes" defaultValue={p?.production_minutes ?? 0} />
        </Field>
        <Field label="Perda (%)" hint="Material que estraga ou sobra. Ex.: 8">
          <DecimalInput name="loss_pct" defaultValue={p?.loss_pct ?? 0} />
        </Field>
        {!isKit && (
          <>
            <Field label="Unidades prontas em estoque" hint="Deixe 0 em produto personalizado.">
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
          <input type="hidden" name="is_custom" value="0" />
        </>
      )}

      <label className="flex items-start gap-3 rounded-xl bg-fill/60 p-3 text-sm">
        <input type="checkbox" name="original_art" defaultChecked={p?.original_art ?? true} />
        <span>
          <strong>Sem marcas e personagens.</strong> A arte é própria, genérica ou, no personalizado, do cliente, que precisa ter o
          direito de usar. Não imprima logos, personagens, artistas ou times sem licença: os marketplaces removem o anúncio e podem
          suspender a loja.
        </span>
      </label>

      {!isKit && (
        <details className="rounded-xl p-3 text-sm ring-1 ring-line" open={hasVariations}>
          <summary className="cursor-pointer font-medium">Variações e ficha técnica (por unidade ou por folha)</summary>
          <div className="mt-4 space-y-4">
            <p className="text-[13px] text-muted">
              Cada combinação vira uma variação do anúncio, com custo e preço próprios. Deixe em branco se o produto não tem variações.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Quantidades" hint="Separe por vírgula.">
                <Input name="var_quantities" defaultValue={variations?.quantities ?? ""} placeholder="50, 100, 150, 200, 250, 300, 350, 400, 450, 500" />
              </Field>
              <Field label="Tamanhos (cm)" hint="Largura x altura, separados por vírgula.">
                <Input name="var_sizes" defaultValue={variations?.sizes ?? ""} placeholder="3x3, 4x4, 5x5, 6x6, 7x7" />
              </Field>
            </div>
            <Field
              label="A ficha técnica (insumos e minutos) é de"
              hint={
                p
                  ? "Ao trocar e salvar, revise os insumos no passo 2."
                  : "Dá para trocar depois, quando quiser, na página do produto (Produtos e kits, toque no produto)."
              }
            >
              <Select name="cost_basis" defaultValue={p?.cost_basis ?? "unidade"}>
                <option value="unidade">1 unidade (o custo multiplica pela quantidade)</option>
                <option value="folha">1 folha (o sistema calcula quantos adesivos cabem e quantas folhas cada variação gasta)</option>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Folha útil: largura (cm)" hint="Área que a impressora imprime.">
                <DecimalInput name="sheet_width_cm" defaultValue={p?.sheet_width_cm ?? 19} />
              </Field>
              <Field label="Folha útil: altura (cm)">
                <DecimalInput name="sheet_height_cm" defaultValue={p?.sheet_height_cm ?? 27} />
              </Field>
              <Field label="Espaço entre adesivos (mm)">
                <DecimalInput name="sheet_gap_mm" defaultValue={p?.sheet_gap_mm ?? 3} />
              </Field>
              <Field label="Preparo por pedido (min)" hint="Ajustar a arte, montar a folha.">
                <DecimalInput name="setup_minutes" defaultValue={p?.setup_minutes ?? 0} />
              </Field>
            </div>
          </div>
        </details>
      )}

      <details className="rounded-xl p-3 text-sm ring-1 ring-line">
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
