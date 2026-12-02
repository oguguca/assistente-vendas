"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field, Input, Segmented } from "@/components/ui";
import { createFirstAdmin, loginWithPassword, loginWithToken } from "./actions";

export function CreateAdminForm() {
  const [state, action, pending] = useActionState(createFirstAdmin, null);
  return (
    <form action={action} className="space-y-4 rounded-2xl bg-surface p-5">
      <div>
        <h2 className="text-[17px] font-semibold">Criar conta</h2>
        <p className="text-[13px] text-muted">Primeiro acesso: esta conta será a administradora do sistema.</p>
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
      <Button type="submit" className="min-h-11 w-full" disabled={pending}>
        {pending ? "Criando..." : "Criar conta e entrar"}
      </Button>
    </form>
  );
}

const MODES = [
  ["token", "Token de acesso"],
  ["senha", "Administrador"],
] as const;

export function LoginForm() {
  const [mode, setMode] = useState<"token" | "senha">("token");
  const [tokenState, tokenAction, tokenPending] = useActionState(loginWithToken, null);
  const [pwState, pwAction, pwPending] = useActionState(loginWithPassword, null);

  return (
    <div className="space-y-4">
      <Segmented label="Forma de acesso" options={MODES} value={mode} onChange={setMode} />
      <div className="rounded-2xl bg-surface p-5">
        {mode === "token" ? (
          <form action={tokenAction} className="space-y-4">
            <Field label="Token" hint="Recebido do administrador. Use em até 2 horas; depois vale 30 dias.">
              <Input name="token" autoComplete="off" spellCheck={false} placeholder="AV-..." required className="font-mono" />
            </Field>
            {tokenState?.error && <Alert tone="bad">{tokenState.error}</Alert>}
            <Button type="submit" className="min-h-11 w-full" disabled={tokenPending}>
              {tokenPending ? "Entrando..." : "Entrar com token"}
            </Button>
          </form>
        ) : (
          <form action={pwAction} className="space-y-4">
            <Field label="E-mail">
              <Input name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Senha">
              <Input name="password" type="password" autoComplete="current-password" required />
            </Field>
            {pwState?.error && <Alert tone="bad">{pwState.error}</Alert>}
            <Button type="submit" className="min-h-11 w-full" disabled={pwPending}>
              {pwPending ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
