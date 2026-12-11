import { Clock, Sparkles, Users, CircleCheck, X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import type { View } from "./types";

export const STATUS: Record<View, { label: string; text: string; bg: string; border: string; Icon: typeof Clock }> = {
  free: { label: "Free", text: "text-sage", bg: "bg-sage/12", border: "border-sage/60", Icon: CircleCheck },
  soon: { label: "Booked soon", text: "text-saffron", bg: "bg-saffron/12", border: "border-saffron/70", Icon: Clock },
  seated: { label: "Seated", text: "text-terracotta", bg: "bg-terracotta/15", border: "border-terracotta/70", Icon: Users },
  cleaning: { label: "Cleaning", text: "text-slate", bg: "bg-slate/12", border: "border-slate/60 border-dashed", Icon: Sparkles },
};

export function Badge({ view }: { view: View }) {
  const s = STATUS[view];
  return (
    <span className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${s.text} ${s.bg}`}>
      <s.Icon className="size-3.5" aria-hidden /> {s.label}
    </span>
  );
}

type BtnProps = { children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger"; type?: "button" | "submit"; disabled?: boolean; className?: string; title?: string };
export function Button({ children, onClick, variant = "ghost", type = "button", disabled, className = "", title }: BtnProps) {
  const v = {
    primary: "bg-gradient-to-b from-[#d8b878] to-[#b8955a] text-ink hover:brightness-110 font-bold shadow-[0_4px_14px_-6px_rgb(201_166_104/.7)]",
    ghost: "bg-transparent text-cream hover:bg-raised border border-line hover:border-saffron/40",
    danger: "bg-transparent text-terracotta hover:bg-terracotta/10 border border-terracotta/40",
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3.5 text-[13px] font-semibold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-semibold text-muted">{label}</span>
      {children}
      {error ? <span role="alert" className="block text-xs font-semibold text-terracotta">{error}</span>
        : hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls = (err?: string) =>
  `w-full rounded-lg border bg-ink px-3 py-2 text-cream placeholder:text-muted/60 outline-none focus:border-saffron ${err ? "border-terracotta" : "border-line"}`;

export type ToastMsg = { id: number; kind: "ok" | "err"; text: string };
export function Toasts({ items, dismiss }: { items: ToastMsg[]; dismiss: (id: number) => void }) {
  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {items.map((t) => <ToastItem key={t.id} t={t} dismiss={dismiss} />)}
    </div>
  );
}
function ToastItem({ t, dismiss }: { t: ToastMsg; dismiss: (id: number) => void }) {
  useEffect(() => { const h = setTimeout(() => dismiss(t.id), 5000); return () => clearTimeout(h); }, [t.id, dismiss]);
  return (
    <div className={`flex items-start gap-2 rounded-md border px-4 py-3 text-sm shadow-2xl ${t.kind === "ok" ? "border-sage/50 bg-panel" : "border-terracotta/60 bg-panel"}`}>
      <span className={`mt-0.5 size-2 shrink-0 rounded-full ${t.kind === "ok" ? "bg-sage" : "bg-terracotta"}`} />
      <p className="flex-1">{t.text}</p>
      <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-muted hover:text-cream"><X className="size-4" /></button>
    </div>
  );
}
