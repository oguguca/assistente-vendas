"use client";

import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { recalculateAll } from "./actions";

export function RecalcButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => setMsg(await recalculateAll()))}>
        {pending ? "Recalculando..." : "Recalcular conciliação"}
      </Button>
      {msg && <Alert tone="info">{msg}</Alert>}
    </div>
  );
}
