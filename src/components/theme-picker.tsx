"use client";

import { useState } from "react";
import { Segmented } from "./ui";

export type Theme = "auto" | "light" | "dark";

const OPTIONS = [
  ["auto", "Automático"],
  ["light", "Claro"],
  ["dark", "Escuro"],
] as const;

/** Escolha do tema: segue o sistema, ou fica sempre claro / sempre escuro. */
export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(t: Theme) {
    setTheme(t);
    const root = document.documentElement;
    if (t === "auto") {
      delete root.dataset.theme;
      document.cookie = "av_tema=; path=/; max-age=0; samesite=lax";
    } else {
      root.dataset.theme = t;
      document.cookie = `av_tema=${t}; path=/; max-age=31536000; samesite=lax`;
    }
  }

  return <Segmented label="Aparência" options={OPTIONS} value={theme} onChange={choose} />;
}
