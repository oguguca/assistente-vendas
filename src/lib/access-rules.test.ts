import { describe, expect, it } from "vitest";
import { expiryFromActivation, looksLikeToken, tokenStatus } from "./access-rules";

const created = new Date("2026-12-02T12:00:00Z");
const base = {
  activate_by: new Date(created.getTime() + 2 * 3_600_000).toISOString(),
  activated_at: null as string | null,
  expires_at: null as string | null,
  revoked_at: null as string | null,
};

describe("validade do token", () => {
  it("tem 2 horas para ser ativado", () => {
    expect(tokenStatus(base, new Date("2026-12-02T13:59:00Z"))).toBe("aguardando");
    expect(tokenStatus(base, new Date("2026-12-02T14:00:01Z"))).toBe("nao_ativado");
  });

  it("vale 30 dias a partir da ativação", () => {
    const activatedAt = new Date("2026-12-02T13:00:00Z");
    const t = { ...base, activated_at: activatedAt.toISOString(), expires_at: expiryFromActivation(activatedAt).toISOString() };
    expect(t.expires_at).toBe("2027-01-01T13:00:00.000Z");
    expect(tokenStatus(t, new Date("2026-12-31T00:00:00Z"))).toBe("ativo");
    expect(tokenStatus(t, new Date("2027-01-01T13:00:01Z"))).toBe("expirado");
  });

  it("revogado vale mais que tudo", () => {
    expect(tokenStatus({ ...base, revoked_at: created.toISOString() }, created)).toBe("revogado");
  });

  it("formato", () => {
    expect(looksLikeToken("AV-" + "a".repeat(32))).toBe(true);
    expect(looksLikeToken("AV-curto")).toBe(false);
  });
});
