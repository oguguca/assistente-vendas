import { beforeAll, describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto";

beforeAll(() => {
  process.env.TOKEN_ENCRYPTION_KEY = "k".repeat(40);
});

describe("criptografia de tokens", () => {
  it("criptografa e descriptografa", () => {
    const enc = encrypt("APP_USR-123");
    expect(enc).not.toContain("APP_USR");
    expect(decrypt(enc)).toBe("APP_USR-123");
  });

  it("detecta adulteração", () => {
    const [v, iv, tag, data] = encrypt("segredo").split(".");
    const tampered = [v, iv, tag, Buffer.from("outra coisa").toString("base64")].join(".");
    expect(() => decrypt(tampered)).toThrow();
    expect(data).toBeTruthy();
  });
});
