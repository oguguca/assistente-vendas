"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "./ui";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 3 * 1024 * 1024;

/**
 * Campo de foto: colar a imagem (Ctrl+V), arrastar ou escolher arquivo.
 * Envia o arquivo no campo "photo" do formulário.
 */
export function PhotoInput({ current, label = "Foto (opcional)" }: { current?: string | null; label?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function use(file: File | null | undefined) {
    setError(null);
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      setError("Use uma imagem JPG, PNG ou WEBP.");
      return;
    }
    if (file.size > MAX) {
      setError("Imagem maior que 3 MB.");
      return;
    }
    const dt = new DataTransfer();
    dt.items.add(new File([file], file.name || `foto.${file.type.split("/")[1]}`, { type: file.type }));
    if (inputRef.current) inputRef.current.files = dt.files;
    setPreview(URL.createObjectURL(file));
  }

  return (
    <div className="text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <div className="flex flex-wrap items-start gap-3">
        <div
          tabIndex={0}
          role="button"
          aria-label="Colar ou soltar imagem"
          onPaste={(e) => {
            const item = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"));
            if (item) {
              e.preventDefault();
              use(item.getAsFile());
            } else {
              setError("Não há imagem copiada. Na loja, clique com o botão direito na foto e escolha “Copiar imagem”.");
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            use(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={cx(
            "flex h-28 w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-fill text-center text-xs text-muted outline-none focus:border-cyan",
            over ? "border-cyan bg-info-tint" : "border-line",
          )}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Foto" className="h-full w-full object-cover" />
          ) : (
            <span className="px-2">Clique aqui e aperte Ctrl+V</span>
          )}
        </div>
        <div className="max-w-sm space-y-1 text-xs text-muted">
          <p>
            <strong className="text-ink">Colar:</strong> na página da loja, clique com o botão direito na foto e escolha “Copiar imagem”. Depois
            clique no quadrado e aperte <kbd>Ctrl</kbd>+<kbd>V</kbd>.
          </p>
          <p>Ou arraste a imagem para o quadrado, ou clique nele para escolher um arquivo.</p>
          <input
            ref={inputRef}
            type="file"
            name="photo"
            accept={TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => use(e.target.files?.[0])}
          />
          {error && <p className="text-bad">{error}</p>}
        </div>
      </div>
    </div>
  );
}
