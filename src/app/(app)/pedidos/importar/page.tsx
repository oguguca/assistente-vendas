import { PageHeader } from "@/components/ui";
import { ImportWizard } from "./import-wizard";

export const metadata = { title: "Importar pedidos" };

export default function ImportarPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Importar planilha"
        subtitle="Plano B quando a API não está conectada: relatório de pedidos ou extrato financeiro baixado da central do marketplace."
      />
      <ImportWizard />
    </div>
  );
}
