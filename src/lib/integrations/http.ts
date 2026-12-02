import "server-only";

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** fetch com tempo limite e erro legível (sem expor tokens na mensagem). */
export async function fetchJson<T = unknown>(url: string, init: RequestInit = {}, label = "API"): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg =
      (body && typeof body === "object" && ("message" in body ? String((body as { message: unknown }).message) : "error" in body ? String((body as { error: unknown }).error) : "")) ||
      res.statusText;
    throw new ApiError(`${label} respondeu ${res.status}: ${msg}`.slice(0, 300), res.status);
  }
  return body as T;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
