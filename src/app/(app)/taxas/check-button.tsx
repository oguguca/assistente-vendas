"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui";
import { markTableChecked } from "./actions";

export function CheckButton({ tableId }: { tableId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() => {
        if (confirm("Você conferiu na página oficial e as taxas continuam iguais? Se mudaram, crie uma nova versão.")) {
          start(() => markTableChecked(tableId));
        }
      }}
    >
      {pending ? "Salvando..." : "Conferi hoje, sem mudanças"}
    </Button>
  );
}
