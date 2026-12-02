"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { clearExampleData } from "./actions";

export function ClearExamples({ count }: { count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="danger"
        disabled={pending || count === 0}
        onClick={() => {
          if (!confirm("Apagar todos os produtos, insumos e custos marcados como exemplo? Isso não pode ser desfeito.")) return;
          start(async () => {
            const r = await clearExampleData();
            setMsg(r.ok ? { ok: true, text: r.message ?? "Pronto." } : { ok: false, text: r.error });
            router.refresh();
          });
        }}
      >
        {pending ? "Apagando..." : count === 0 ? "Nenhum dado de exemplo" : `Apagar dados de exemplo (${count})`}
      </Button>
      {msg && <Alert tone={msg.ok ? "ok" : "bad"}>{msg.text}</Alert>}
    </div>
  );
}
