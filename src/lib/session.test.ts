import { beforeAll, describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "./session";

beforeAll(() => {
  process.env.AUTH_SECRET = "x".repeat(40);
});

describe("sessão", () => {
  it("assina e valida", async () => {
    const t = await createSessionToken("a@b.com");
    expect(await verifySessionToken(t)).toBe("a@b.com");
  });

  it("rejeita token alterado ou expirado", async () => {
    const t = await createSessionToken("a@b.com");
    const [p, s] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ e: "outro@b.com", x: Date.now() + 1e9 })).toString("base64url");
    expect(await verifySessionToken(`${forged}.${s}`)).toBeNull();
    expect(await verifySessionToken(`${p}.${s}x`)).toBeNull();
    const old = await createSessionToken("a@b.com", Date.now() - 40 * 86_400_000);
    expect(await verifySessionToken(old)).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
  });
});
