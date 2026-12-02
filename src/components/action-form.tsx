"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/form";
import { Alert, Button } from "./ui";

/** Formulário com server action que mostra erro/sucesso sem perder o que foi digitado. */
export function ActionForm({
  action,
  children,
  submitLabel = "Salvar",
  className,
}: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="mt-4 space-y-3">
        {state && !state.ok && <Alert tone="bad">{state.error}</Alert>}
        {state?.ok && state.message && <Alert tone="ok">{state.message}</Alert>}
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
