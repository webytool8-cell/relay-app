"use client";

import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronLeft, CircleAlert, type LucideIcon, X } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useId, useRef } from "react";
import { type Attention, ATTENTION_LABEL, type Option, type Priority, PRIORITY_LABEL } from "@/lib/model";
import { markForward } from "@/lib/router";

export function Link({ to, ...props }: { to: string } & Omit<ComponentProps<"a">, "href">) {
  return <a href={`#${to}`} onClick={markForward} {...props} />;
}

export function Page({
  title,
  subtitle,
  back,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  back?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-3xl items-center gap-1 px-4">
          {back && (
            <Link to={back} aria-label="Back" className="-ml-3 grid size-11 place-items-center rounded-full text-accent-strong">
              <ChevronLeft size={26} />
            </Link>
          )}
          <div className="min-w-0 flex-1 py-2">
            <h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
          </div>
          {actions}
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+96px)] md:pb-10">
        {children}
      </main>
    </>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={clsx("overflow-hidden rounded-2xl border border-line bg-card", className)} {...props} />;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1 flex min-h-9 items-center justify-between gap-3 px-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Collapsible({
  title,
  detail,
  open,
  children,
}: {
  title: string;
  detail?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <Card>
      <details open={open} className="group">
        <summary className="flex min-h-14 list-none items-center gap-3 px-4 py-2">
          <h2 className="flex-1 font-semibold">{title}</h2>
          <span className="text-sm text-muted">{detail}</span>
          <ChevronDown size={20} className="text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-line">{children}</div>
      </details>
    </Card>
  );
}

type ButtonKind = "primary" | "secondary" | "danger";
export function Button({
  kind = "secondary",
  icon: Icon,
  className,
  children,
  ...props
}: { kind?: ButtonKind; icon?: LucideIcon } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={clsx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-medium active:opacity-70 disabled:opacity-50",
        kind === "primary" && "bg-[#1b63b8] text-white",
        kind === "secondary" && "border border-line bg-card text-ink",
        kind === "danger" && "bg-crit-soft text-crit-ink",
        className,
      )}
      {...props}
    >
      {Icon && <Icon size={18} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, ...props }: { icon: LucideIcon; label: string } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-full text-accent-strong active:bg-accent-soft"
      {...props}
    >
      <Icon size={22} aria-hidden />
    </button>
  );
}

/** Scrollable row of single-choice pills. */
export function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
  wrap,
}: {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  wrap?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx("flex gap-2", wrap ? "flex-wrap" : "-mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none]")}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium",
            o.value === value ? "border-[#1b63b8] bg-[#1b63b8] text-white" : "border-line bg-card text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-sm text-muted">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1 block text-sm font-medium text-crit-ink">
          {error}
        </span>
      )}
    </label>
  );
}

export function Select<T extends string>({
  options,
  value,
  onChange,
  className,
  ...props
}: { options: Option<T>[]; value: T; onChange: (value: T) => void } & Omit<
  ComponentProps<"select">,
  "value" | "onChange"
>) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={className ?? "field"}
      {...props}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between bg-card py-2 pr-2 pl-5">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </div>
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </dialog>
  );
}

const ATTENTION_STYLE: Record<Attention, { icon: LucideIcon; pill: string; mark: string }> = {
  green: { icon: CheckCircle2, pill: "bg-good-soft", mark: "text-good" },
  yellow: { icon: CircleAlert, pill: "bg-warn-soft", mark: "text-warn" },
  red: { icon: AlertTriangle, pill: "bg-crit-soft", mark: "text-crit" },
};
export function AttentionBadge({ level }: { level: Attention }) {
  const { icon: Icon, pill, mark } = ATTENTION_STYLE[level];
  return (
    <span className={clsx("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium", pill)}>
      <Icon size={14} strokeWidth={2.5} className={clsx(mark, level === "yellow" && "brightness-75 dark:brightness-100")} aria-hidden />
      {ATTENTION_LABEL[level]}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return (
    <span
      className={clsx(
        "rounded-md px-1.5 py-0.5 text-xs font-medium",
        priority === "urgent" && "bg-crit-soft text-crit-ink",
        priority === "high" && "bg-warn-soft",
        (priority === "medium" || priority === "low") && "bg-bg text-muted",
      )}
    >
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function ProgressBar({ label, value, large }: { label: string; value: number | null; large?: boolean }) {
  const text = value === null ? "N/A" : `${value}%`;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className={large ? "font-medium" : "text-muted"}>{label}</span>
        <span className="font-medium tabular-nums">{text}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value ?? 0}
        aria-valuetext={text}
        className={clsx("overflow-hidden rounded-full bg-accent-soft", large ? "h-2.5" : "h-1.5")}
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted">{children}</p>;
}
