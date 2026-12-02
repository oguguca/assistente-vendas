"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { generateToken } from "./actions";

export function GenerateToken() {
  const [state, action, pending] = useActionState(generateToken, null);
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3" onSubmit={() => setCopied(false)}>
        <Field label="Para quem é o token?" className="min-w-56 flex-1">
          <Input name="name" placeholder="Ex.: Maria" maxLength={80} required />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Gerando..." : "Gerar token"}
        </Button>
      </form>

      {state && !state.ok && <Alert tone="bad">{state.error}</Alert>}
      {state?.ok && (
        <Alert tone="ok" title={`Token de ${state.name}`}>
          <p>Copie agora: por segurança ele não será mostrado de novo.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-surface px-2 py-1 font-mono text-sm text-ink">{state.token}</code>
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(state.token);
                setCopied(true);
              }}
            >
              {copied ? "Copiado!" : "Copiar"}
            </Button>
          </div>
          <p className="mt-2 text-xs">
            Precisa ser usado até {formatDateTime(state.activateBy)} (2 horas). Depois de ativado, vale 30 dias.
          </p>
        </Alert>
      )}
    </div>
  );
}
