import { DecimalInput, Field, Input, Select, Textarea } from "@/components/ui";
import type { Supply } from "@/lib/types";

const UNITS = ["folha", "un", "ml", "m", "m²", "g", "rolo", "cm"];

export function SupplyFields({ s }: { s?: Supply }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome" className="sm:col-span-2">
        <Input name="name" defaultValue={s?.name} required placeholder="Papel adesivo vinil branco A4" />
      </Field>
      <Field label="Tipo">
        <Select name="kind" defaultValue={s?.kind ?? "producao"}>
          <option value="producao">Produção</option>
          <option value="embalagem">Embalagem</option>
        </Select>
      </Field>
      <Field label="Unidade" hint="folha, ml, m, un...">
        <Input name="unit" defaultValue={s?.unit} required list="unidades" />
        <datalist id="unidades">
          {UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </Field>
      <Field label="Preço pago (R$)">
        <DecimalInput name="price_paid" defaultValue={s?.price_paid} required />
      </Field>
      <Field label="Quantidade comprada" hint="Na unidade acima. Custo por unidade = preço ÷ quantidade.">
        <DecimalInput name="qty_purchased" defaultValue={s?.qty_purchased ?? 1} required />
      </Field>
      <Field label="Estoque atual">
        <DecimalInput name="stock" defaultValue={s?.stock ?? 0} />
      </Field>
      <Field label="Estoque mínimo (alerta)">
        <DecimalInput name="min_stock" defaultValue={s?.min_stock ?? 0} />
      </Field>
      <Field label="Observações" className="sm:col-span-2">
        <Textarea name="notes" defaultValue={s?.notes ?? ""} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="is_example" defaultChecked={s?.is_example ?? false} className="h-4 w-4" />
        Preço de exemplo (ainda não é o valor real da nota)
      </label>
    </div>
  );
}
