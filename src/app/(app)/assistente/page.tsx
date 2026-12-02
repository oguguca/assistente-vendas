import { Alert, Button, Card, Input, PageHeader } from "@/components/ui";
import { loadCrafts } from "@/lib/ai/context";
import { aiLabel, aiProvider } from "@/lib/ai/provider";
import { sql } from "@/lib/db";
import { addCraft, removeCraft } from "./actions";
import { Assistant } from "./assistant";

export const metadata = { title: "Assistente IA" };

export default async function AssistentePage() {
  const [products, crafts] = await Promise.all([
    sql<{ id: string; name: string }>("select id, name from products where active order by is_kit, name"),
    loadCrafts(),
  ]);
  const configured = aiProvider() !== null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Assistente IA" subtitle={`Ideias, análise de produtos, anúncios e conversa. Modelo: ${aiLabel()}.`} />
      <Alert tone="warn" title="Confira sempre">
        A IA não pesquisa preços em tempo real e pode errar: as sugestões precisam ser conferidas. Taxas, preços e lucros vêm sempre do
        motor de taxas do sistema, nunca da IA. Use só arte própria ou genérica: marcas, personagens, artistas, times e logos sem
        licença derrubam anúncios e podem suspender a loja.
      </Alert>
      {!configured && (
        <Alert tone="bad">
          Assistente sem chave: defina GEMINI_API_KEY (Google AI Studio) ou GROQ_API_KEY (console.groq.com) no servidor. Os dois têm plano
          gratuito.
        </Alert>
      )}
      <Assistant products={products} />

      <Card title="O que a gráfica fabrica (usado nas ideias)">
        <ul className="flex flex-wrap gap-2">
          {crafts.map((c) => (
            <li key={c.id} className="flex items-center gap-1 rounded-full border border-line bg-white py-1 pl-3 pr-1 text-sm">
              {c.name}
              <form action={removeCraft.bind(null, c.id)}>
                <button type="submit" aria-label={`Remover ${c.name}`} className="rounded-full px-2 text-muted hover:bg-stone-100 hover:text-bad">
                  ×
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addCraft} className="mt-3 flex gap-2">
          <Input name="name" placeholder="Ex.: Placas em PVC" maxLength={120} required className="max-w-xs" />
          <Button type="submit" variant="secondary">
            Adicionar
          </Button>
        </form>
      </Card>
    </div>
  );
}
