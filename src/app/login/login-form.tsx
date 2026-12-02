"use client";

import { useActionState, useState } from "react";
import { Alert, Button, cx, Field, Input } from "@/components/ui";
import { createFirstAdmin, loginWithPassword, loginWithToken } from "./actions";

export function CreateAdminForm() {
  const [state, action, pending] = useActionState(createFirstAdmin, null);
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-semibold">Criar conta</h2>
        <p className="text-xs text-muted">Primeiro acesso: esta conta será a administradora do sistema.</p>
      </div>
      <Field label="Seu nome">
        <Input name="name" autoComplete="name" required />
      </Field>
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Senha" hint="Mínimo de 10 caracteres.">
        <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirme a senha">
        <Input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      {state?.error && <Alert tone="bad">{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Criando..." : "Criar conta e entrar"}
      </Button>
    </form>
  );
}

export function LoginForm() {
  const [mode, setMode] = useState<"token" | "senha">("token");
  const [tokenState, tokenAction, tokenPending] = useActionState(loginWithToken, null);
  const [pwState, pwAction, pwPending] = useActionState(loginWithPassword, null);

  return (
    <div className="rounded-lg border border-line bg-white shadow-sm">
      <div role="tablist" aria-label="Forma de acesso" className="grid grid-cols-2 border-b border-line text-sm">
        {(
          [
            ["token", "Token de acesso"],
            ["senha", "Administrador"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={cx("px-3 py-3 font-medium", mode === key ? "border-b-2 border-ink text-ink" : "text-muted hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "token" ? (
        <form action={tokenAction} className="space-y-4 p-5">
          <Field label="Token" hint="Recebido do administrador. Deve ser usado em até 2 horas e vale 30 dias.">
            <Input name="token" autoComplete="off" spellCheck={false} placeholder="AV-..." required className="font-mono" />
          </Field>
          {tokenState?.error && <Alert tone="bad">{tokenState.error}</Alert>}
          <Button type="submit" className="w-full" disabled={tokenPending}>
            {tokenPending ? "Entrando..." : "Entrar com token"}
          </Button>
        </form>
      ) : (
        <form action={pwAction} className="space-y-4 p-5">
          <Field label="E-mail">
            <Input name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Senha">
            <Input name="password" type="password" autoComplete="current-password" required />
          </Field>
          {pwState?.error && <Alert tone="bad">{pwState.error}</Alert>}
          <Button type="submit" className="w-full" disabled={pwPending}>
            {pwPending ? "Entrando..." : "Entrar"}
          </Button>
        </form>
      )}
    </div>
  );
}
