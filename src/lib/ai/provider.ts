import "server-only";

/**
 * Provedores de IA com plano gratuito: Google Gemini ou Groq.
 * A chave fica só no servidor (GEMINI_API_KEY ou GROQ_API_KEY).
 */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

type Provider = "gemini" | "groq";

export function aiProvider(): Provider | null {
  const pref = process.env.AI_PROVIDER?.toLowerCase();
  if (pref === "groq" && process.env.GROQ_API_KEY) return "groq";
  if (pref === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GROQ_API_KEY) return "groq";
  return null;
}

export function aiLabel(): string {
  const p = aiProvider();
  if (p === "gemini") return `Google Gemini (${process.env.GEMINI_MODEL || "gemini-2.5-flash"})`;
  if (p === "groq") return `Groq (${process.env.GROQ_MODEL || "llama-3.3-70b-versatile"})`;
  return "não configurado";
}

export async function generate(opts: { system: string; messages: ChatMessage[]; json?: boolean; temperature?: number }): Promise<string> {
  const provider = aiProvider();
  if (!provider) throw new Error("Configure GEMINI_API_KEY ou GROQ_API_KEY no servidor para usar o assistente.");
  const temperature = opts.temperature ?? 0.7;

  if (provider === "gemini") {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: opts.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { temperature, ...(opts.json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    } | null;
    if (!res.ok) throw new Error(`Gemini: ${body?.error?.message ?? res.statusText}`);
    const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new Error("A IA não devolveu resposta. Tente de novo.");
    return text;
  }

  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model,
      temperature,
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } } | null;
  if (!res.ok) throw new Error(`Groq: ${body?.error?.message ?? res.statusText}`);
  const text = body?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("A IA não devolveu resposta. Tente de novo.");
  return text;
}

/** Extrai JSON da resposta (aceita bloco ```json). */
export function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  return JSON.parse(cleaned) as T;
}
