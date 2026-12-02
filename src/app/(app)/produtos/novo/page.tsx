import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { createProduct } from "../actions";
import { ProductFields } from "../product-fields";

export const metadata = { title: "Novo produto" };

export default async function NovoProdutoPage({ searchParams }: { searchParams: Promise<{ kit?: string }> }) {
  const isKit = (await searchParams).kit === "1";
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={isKit ? "Novo kit" : "Novo produto"}
        subtitle="Depois de salvar, você monta a ficha técnica (insumos, embalagem e itens do kit)."
      />
      <Card>
        <ActionForm action={createProduct} submitLabel="Salvar e montar ficha técnica">
          <input type="hidden" name="is_kit" value={isKit ? "1" : "0"} />
          <ProductFields isKit={isKit} />
        </ActionForm>
      </Card>
    </div>
  );
}
