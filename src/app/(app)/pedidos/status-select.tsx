"use client";

import { useState, useTransition } from "react";
import { Select } from "@/components/ui";
import { ORDER_STATUS, type OrderStatus } from "@/lib/orders/types";
import { changeOrderStatus } from "./actions";

const STOCK_HINT: Partial<Record<OrderStatus, string>> = {
  produzido: "Marcar como produzido dá baixa nos insumos e soma ao estoque do produto. Continuar?",
  enviado: "Marcar como enviado dá baixa no estoque do produto e na embalagem. Continuar?",
  entregue: "Se ainda não foi marcado como enviado, a baixa de estoque e embalagem será feita agora. Continuar?",
};

export function StatusSelect({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <Select
        aria-label="Status do pedido"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as OrderStatus;
          const hint = STOCK_HINT[next];
          if (hint && !confirm(hint)) return;
          setError(null);
          setValue(next);
          start(async () => {
            try {
              await changeOrderStatus(orderId, next);
            } catch (err) {
              setValue(status);
              setError(err instanceof Error ? err.message : "Erro ao mudar o status");
            }
          });
        }}
        className="min-w-36"
      >
        {ORDER_STATUS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}
