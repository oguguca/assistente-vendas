"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, cx, Field, Input, Select, Textarea } from "@/components/ui";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";
import { analyzeAction, chatAction, ideasAction, listingAction, type AiResult, type Idea, type Listing } from "./actions";

type Tab = "ideias" | "analise" | "anuncio" | "chat";
const TABS: [Tab, string][] = [
  ["ideias", "Ideias de produtos"],
  ["analise", "Analisar produto"],
  ["anuncio", "Criar anúncio"],
  ["chat", "Conversar"],
];

function Warnings({ r }: { r: AiResult<unknown> | null }) {
  if (!r) return null;
  if (!r.ok) return <Alert tone="bad">{r.error}</Alert>;
  return (
    <>
      {r.warnings.map((w) => (
        <Alert key={w} tone="bad">
          {w}
        </Alert>
      ))}
    </>
  );
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="text-xs text-cyan underline"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
      }}
    >
      {done ? "copiado" : "copiar"}
    </button>
  );
}

export function Assistant({ products }: { products: { id: string; name: string }[] }) {
  const [tab, setTab] = useState<Tab>("ideias");
  const [pending, start] = useTransition();
  const [ideas, setIdeas] = useState<AiResult<Idea[]> | null>(null);
  const [analysis, setAnalysis] = useState<AiResult<string> | null>(null);
  const [listing, setListing] = useState<AiResult<Listing> | null>(null);
  const [chat, setChat] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [chatErr, setChatErr] = useState<AiResult<string> | null>(null);
  const [theme, setTheme] = useState("");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [market, setMarket] = useState<Marketplace>("shopee");
  const [question, setQuestion] = useState("");

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-line">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cx("px-3 py-2 text-sm font-medium", tab === k ? "border-b-2 border-ink" : "text-muted hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "ideias" && (
        <Card>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => setIdeas(await ideasAction(theme)));
            }}
          >
            <Field label="Tema ou público (opcional)" className="min-w-64 flex-1">
              <Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Ex.: professoras, plantas, pets, papelaria fofa" />
            </Field>
            <Button type="submit" disabled={pending}>
              {pending ? "Pensando..." : "Sugerir ideias"}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted">
            Só produtos físicos que a gráfica faz, que podem ser anunciados na Shopee, TikTok Shop ou Mercado Livre e enviados pelo correio.
          </p>
          <div className="mt-4 space-y-3">
            <Warnings r={ideas} />
            {ideas?.ok && (
              <ul className="grid gap-3 sm:grid-cols-2">
                {ideas.data.map((i) => (
                  <li key={i.nome} className="rounded-md border border-line p-3 text-sm">
                    <p className="font-semibold">{i.nome}</p>
                    <p className="mt-1">
                      <span className="text-muted">Público:</span> {i.publico}
                    </p>
                    <p>
                      <span className="text-muted">Faixa de preço (estimativa):</span> {i.faixa_preco}
                    </p>
                    <p>
                      <span className="text-muted">Insumos:</span> {i.insumos}
                    </p>
                    <p>
                      <span className="text-muted">Dificuldade:</span> {i.dificuldade}
                    </p>
                    {i.onde_vender && (
                      <p>
                        <span className="text-muted">Onde vender:</span> {i.onde_vender}
                      </p>
                    )}
                    {i.envio && (
                      <p>
                        <span className="text-muted">Envio:</span> {i.envio}
                      </p>
                    )}
                    <p className="mt-1 text-muted">{i.por_que}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {tab === "analise" && (
        <Card>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => setAnalysis(await analyzeAction(productId)));
            }}
          >
            <Field label="Produto ou kit" className="min-w-64 flex-1">
              <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" disabled={pending || !productId}>
              {pending ? "Analisando..." : "Analisar"}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted">A análise usa os custos cadastrados e os preços calculados pelo motor de taxas do sistema.</p>
          <div className="mt-4 space-y-3">
            <Warnings r={analysis} />
            {analysis?.ok && <div className="whitespace-pre-wrap rounded-md bg-stone-50 p-3 text-sm">{analysis.data}</div>}
          </div>
        </Card>
      )}

      {tab === "anuncio" && (
        <Card>
          <form
            className="grid gap-3 sm:grid-cols-[1fr_200px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => setListing(await listingAction(productId, market)));
            }}
          >
            <Field label="Produto ou kit">
              <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Marketplace">
              <Select value={market} onChange={(e) => setMarket(e.target.value as Marketplace)}>
                {MARKETPLACES.map((m) => (
                  <option key={m} value={m}>
                    {MARKETPLACE_LABEL[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={pending || !productId}>
                {pending ? "Escrevendo..." : "Gerar anúncio"}
              </Button>
            </div>
          </form>
          <div className="mt-4 space-y-3">
            <Warnings r={listing} />
            {listing?.ok && (
              <div className="space-y-3 text-sm">
                <p className="text-xs text-muted">{listing.data.limites}</p>
                <div>
                  <p className="flex items-center gap-2 font-medium">
                    Título ({listing.data.titulo.length} caracteres) <Copy text={listing.data.titulo} />
                  </p>
                  <p className="rounded-md bg-stone-50 p-2">{listing.data.titulo}</p>
                  {listing.data.titulo_cortado && <p className="text-xs text-warn">O título passou do limite e foi encurtado.</p>}
                </div>
                <div>
                  <p className="flex items-center gap-2 font-medium">
                    Descrição ({listing.data.descricao.length} caracteres) <Copy text={listing.data.descricao} />
                  </p>
                  <p className="whitespace-pre-wrap rounded-md bg-stone-50 p-2">{listing.data.descricao}</p>
                </div>
                <div>
                  <p className="flex items-center gap-2 font-medium">
                    Palavras-chave <Copy text={listing.data.palavras_chave.join(", ")} />
                  </p>
                  <p className="rounded-md bg-stone-50 p-2">{listing.data.palavras_chave.join(", ")}</p>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {tab === "chat" && (
        <Card>
          <div className="max-h-[50vh] space-y-3 overflow-y-auto" aria-live="polite">
            {chat.length === 0 && (
              <p className="text-sm text-muted">
                Pergunte sobre seus produtos, custos e vendas. Ex.: &quot;Qual produto tem a pior margem na Shopee?&quot;
              </p>
            )}
            {chat.map((m, i) => (
              <div
                key={i}
                className={cx(
                  "whitespace-pre-wrap rounded-md p-3 text-sm",
                  m.role === "user" ? "ml-auto max-w-[85%] bg-ink text-white" : "mr-auto max-w-[90%] bg-stone-100",
                )}
              >
                {m.content}
              </div>
            ))}
          </div>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const q = question.trim();
              if (!q) return;
              const next = [...chat, { role: "user" as const, content: q }];
              setChat(next);
              setQuestion("");
              start(async () => {
                const r = await chatAction(next);
                setChatErr(r);
                if (r.ok) setChat([...next, { role: "assistant", content: r.data }]);
              });
            }}
          >
            <Textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Escreva sua pergunta"
              className="min-h-12"
              aria-label="Pergunta"
            />
            <Button type="submit" disabled={pending}>
              {pending ? "..." : "Enviar"}
            </Button>
          </form>
          <div className="mt-2">
            <Warnings r={chatErr} />
          </div>
        </Card>
      )}
    </div>
  );
}
