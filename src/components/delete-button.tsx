"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/form";
import { Button, cx } from "./ui";

/** Botão de excluir com confirmação e mensagem de erro amigável. */
export function DeleteButton({
  action,
  confirmText,
  label = "Excluir",
  redirectTo,
  small = false,
}: {
  action: () => Promise<ActionResult>;
  confirmText: string;
  label?: string;
  redirectTo?: string;
  small?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-start">
      <Button
        type="button"
        variant={small ? "ghost" : "danger"}
        disabled={pending}
        className={cx(small && "min-h-8 px-2 text-xs text-bad hover:bg-bad-tint")}
        onClick={() => {
          if (!confirm(confirmText)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if (!r.ok) {
              setError(r.error);
              return;
            }
            if (redirectTo) router.push(redirectTo);
            router.refresh();
          });
        }}
      >
        {pending ? "Excluindo..." : label}
      </Button>
      {error && <span className="mt-1 max-w-64 text-xs text-bad">{error}</span>}
    </span>
  );
}
