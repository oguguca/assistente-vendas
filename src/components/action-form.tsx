"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/form";
import { Alert, Button, cx } from "./ui";

/** Formulário com server action que mostra erro/sucesso sem perder o que foi digitado. */
export function ActionForm({
  action,
  children,
  submitLabel = "Salvar",
  className,
  inline = false,
}: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
  /** Campos e botão na mesma linha (listas editáveis). */
  inline?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const messages = (
    <>
      {state && !state.ok && <Alert tone="bad">{state.error}</Alert>}
      {state?.ok && state.message && <Alert tone="ok">{state.message}</Alert>}
    </>
  );

  if (inline) {
    return (
      <form action={formAction} className={cx("flex flex-wrap items-end gap-2", className)}>
        {children}
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "..." : submitLabel}
        </Button>
        {state && <div className="w-full">{messages}</div>}
      </form>
    );
  }

  return (
    <form action={formAction} className={className}>
      {children}
      <div className="mt-4 space-y-3">
        {messages}
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
