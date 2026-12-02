import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/** Título grande da página, como nos apps da Apple. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-2">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[32px] font-bold leading-[1.15] tracking-[-0.02em] sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-snug text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Grupo de conteúdo: título pequeno acima e um bloco arredondado, sem sombra. */
export function Card({ title, children, className, actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={className}>
      {(title || actions) && (
        <div className="mb-1.5 flex min-h-7 items-end justify-between gap-2 px-4">
          {title && <h2 className="text-[13px] font-semibold text-muted">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="rounded-xl bg-surface p-4">{children}</div>
    </section>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:brightness-110 active:brightness-95",
  secondary: "bg-fill text-accent hover:bg-fill-strong",
  danger: "bg-bad-tint text-bad hover:brightness-95",
  ghost: "text-accent hover:bg-fill",
};
const buttonBase =
  "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[15px] font-medium transition-[background-color,filter] disabled:cursor-not-allowed disabled:opacity-40";

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(buttonBase, variants[variant], className)} {...props} />;
}

export function LinkButton({ variant = "secondary", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(buttonBase, variants[variant], className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block text-[15px]", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] leading-snug text-muted">{hint}</span>}
    </label>
  );
}

const inputCls =
  "w-full min-h-10 rounded-[10px] bg-fill px-3 text-[15px] text-ink placeholder:text-muted/70 outline-none transition-shadow focus:bg-surface focus:ring-2 focus:ring-accent";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputCls, className)} {...props} />;
}

/** Campo numérico no padrão brasileiro (aceita vírgula). */
export function DecimalInput({ className, defaultValue, ...props }: Omit<ComponentProps<"input">, "defaultValue"> & { defaultValue?: number | string | null }) {
  const initial =
    defaultValue === undefined
      ? undefined
      : typeof defaultValue === "number"
        ? String(defaultValue).replace(".", ",")
        : (defaultValue ?? "");
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      className={cx(inputCls, "num", className)}
      {...(initial !== undefined ? { defaultValue: initial } : {})}
      {...props}
    />
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputCls, "appearance-auto pr-2", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputCls, "min-h-24 py-2.5", className)} {...props} />;
}

type Tone = "neutral" | "ok" | "warn" | "bad" | "info";
const tones: Record<Tone, string> = {
  neutral: "bg-fill text-muted",
  ok: "bg-ok-tint text-ok",
  warn: "bg-warn-tint text-warn",
  bad: "bg-bad-tint text-bad",
  info: "bg-info-tint text-accent",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium", tones[tone])}>{children}</span>;
}

const alertTones: Record<Tone, string> = {
  neutral: "bg-surface text-ink",
  ok: "bg-ok-tint text-ink [&_.alert-title]:text-ok",
  warn: "bg-warn-tint text-ink [&_.alert-title]:text-warn",
  bad: "bg-bad-tint text-ink [&_.alert-title]:text-bad",
  info: "bg-info-tint text-ink [&_.alert-title]:text-accent",
};

export function Alert({ tone = "info", title, children }: { tone?: Tone; title?: ReactNode; children?: ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={cx("rounded-xl px-4 py-3 text-[14px] leading-snug", alertTones[tone])}>
      {title && <p className="alert-title font-semibold">{title}</p>}
      {children && <div className={cx(title ? "mt-1" : undefined)}>{children}</div>}
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-max border-collapse text-[14px] [&_tbody_tr:last-child_td]:border-b-0 [&_td]:border-b [&_td]:border-line/70 [&_td]:px-2 [&_td]:py-2.5 [&_th]:px-2 [&_th]:pb-2 [&_th]:text-left [&_th]:text-[12px] [&_th]:font-medium [&_th]:text-muted">
        {children}
      </table>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-surface px-6 py-10 text-center text-[15px] text-muted">{children}</p>;
}

/** Controle segmentado (abas curtas), como no iOS. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cx("flex rounded-[9px] bg-fill p-0.5", className)}>
      {options.map(([key, text]) => (
        <button
          key={key}
          role="tab"
          type="button"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={cx(
            "min-h-8 flex-1 rounded-[7px] px-3 text-[13px] font-medium transition-colors",
            value === key ? "bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-ink/80 hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
