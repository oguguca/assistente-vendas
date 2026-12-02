import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { saveSupply } from "../actions";
import { SupplyFields } from "../supply-fields";

export const metadata = { title: "Novo insumo" };

export default function NovoInsumoPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Adicionar insumo" subtitle="Ex.: papel adesivo, tinta, envelope, etiqueta." />
      <Card>
        <ActionForm action={saveSupply.bind(null, null)}>
          <SupplyFields />
        </ActionForm>
      </Card>
    </div>
  );
}
