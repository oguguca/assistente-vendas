"use client";

import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import type { Marketplace } from "@/lib/types";
import { syncNow } from "./actions";

export function SyncButton({ marketplace }: { marketplace: Marketplace }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await syncNow(marketplace);
            setMsg({ ok: r.ok, text: r.message });
          })
        }
      >
        {pending ? "Sincronizando..." : "Sincronizar pedidos agora"}
      </Button>
      {msg && <Alert tone={msg.ok ? "ok" : "bad"}>{msg.text}</Alert>}
    </div>
  );
}
