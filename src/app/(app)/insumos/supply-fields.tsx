import { DecimalInput, Field, Input, Select, Textarea } from "@/components/ui";
import type { Supply } from "@/lib/types";

const UNITS = ["folha", "un", "ml", "m", "m²", "g", "rolo", "cm"];

export function SupplyFields({ s }: { s?: Supply }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <Field label="Nome do insumo">
          <Input name="name" defaultValue={s?.name} required placeholder="Ex.: Papel adesivo vinil A4" />
        </Field>
        <Field label="Usado para">
          <Select name="kind" defaultValue={s?.kind ?? "producao"}>
            <option value="producao">Fazer o produto</option>
            <option value="embalagem">Embalar o envio</option>
          </Select>
        </Field>
      </div>

      <fieldset className="rounded-md border border-line p-3">
        <legend className="px-1 text-sm font-medium">Última compra</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Paguei (R$)">
            <DecimalInput name="price_paid" defaultValue={s?.price_paid} required placeholder="59,90" />
          </Field>
          <Field label="Por quantos">
            <DecimalInput name="qty_purchased" defaultValue={s?.qty_purchased ?? 1} required placeholder="20" />
          </Field>
          <Field label="Unidade">
            <Input name="unit" defaultValue={s?.unit} required list="unidades" placeholder="folha" />
            <datalist id="unidades">
              {UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted">O sistema divide o valor pela quantidade para saber o custo de cada unidade.</p>
        <Field label="Link de onde comprei (opcional)" hint="Para conferir o preço atual com um clique, já que ele muda." className="mt-3">
          <Input name="purchase_url" type="text" inputMode="url" autoComplete="off" defaultValue={s?.purchase_url ?? ""} placeholder="https://shopee.com.br/..." />
        </Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quanto tenho em estoque">
          <DecimalInput name="stock" defaultValue={s?.stock ?? 0} />
        </Field>
        <Field label="Avisar quando ficar abaixo de">
          <DecimalInput name="min_stock" defaultValue={s?.min_stock ?? 0} />
        </Field>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Mais opções</summary>
        <div className="mt-3 space-y-3">
          <Field label="Observações">
            <Textarea name="notes" defaultValue={s?.notes ?? ""} />
          </Field>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="is_example" defaultChecked={s?.is_example ?? false} className="h-4 w-4" />
            Valor de exemplo (ainda não é o preço real)
          </label>
        </div>
      </details>
    </div>
  );
}
