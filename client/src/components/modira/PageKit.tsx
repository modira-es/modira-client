import type { ComponentType, ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { CountUp } from "@/components/modira/Motion";

/**
 * ============================================================
 * PIEZAS COMUNES DE LAS PÁGINAS DEL PORTAL
 * ============================================================
 * Escala de la identidad: etiqueta mono 11 · H1 32 · KPI en
 * Schibsted Grotesk · texto de interfaz 15. Tarjetas de radio 18.
 */

/** Contenedor de página: un único ancho y un único margen lateral. */
export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "m-page mx-auto w-full max-w-[1320px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-16 lg:pt-10",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow = "Área de cliente",
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="m-mono mb-2 text-ink-muted">{eyebrow}</p>
        <h1 className="m-page-title">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export type StatTone = "default" | "success" | "warning" | "danger";

export type StatItem = {
  label: string;
  /** Número a animar. Si no es numérico, usar `display`. */
  value?: number;
  /** Texto fijo cuando la cifra no es un número simple. */
  display?: ReactNode;
  format?: (value: number) => string;
  detail?: ReactNode;
  icon?: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  /** Solo estados: la cifra destacada usa el primario (`lead`). */
  tone?: StatTone;
  /** La cifra destacada de la pantalla: una por cuadrícula. */
  lead?: boolean;
  onClick?: () => void;
  actionLabel?: string;
};

const toneText: Record<StatTone, string> = {
  default: "text-ink",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

/**
 * Cuadrícula de métricas: 2 columnas en móvil, 4 en escritorio.
 * Las cifras cuentan desde 0 cada vez que la página se monta.
 */
export function StatGrid({
  items,
  className,
  label,
}: {
  items: StatItem[];
  className?: string;
  label?: string;
}) {
  return (
    <section
      aria-label={label ?? "Resumen en cifras"}
      className={cn(
        "m-reveal mb-8 grid grid-cols-2 gap-3 sm:gap-4",
        items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "",
        className,
      )}
    >
      {items.map((item) => (
        <StatCard key={item.label} item={item} />
      ))}
    </section>
  );
}

export function StatCard({ item }: { item: StatItem }) {
  const Icon = item.icon;
  const numberClass = item.lead ? "text-brand-ink" : toneText[item.tone ?? "default"];

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="m-mono text-ink-muted [overflow-wrap:anywhere]">{item.label}</p>
        {item.onClick ? (
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-ink-faint transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
            strokeWidth={1.75}
            aria-hidden={true}
          />
        ) : Icon ? (
          <Icon className="h-4 w-4 shrink-0 text-ink-faint" strokeWidth={1.75} aria-hidden={true} />
        ) : null}
      </div>
      <p className={cn("m-num mt-auto whitespace-nowrap pt-4 text-[clamp(20px,14cqi,36px)]", numberClass)}>
        {typeof item.value === "number" ? (
          <CountUp value={item.value} format={item.format} />
        ) : (
          item.display ?? "—"
        )}
      </p>
      {item.detail ? (
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-ink-muted">{item.detail}</p>
      ) : null}
    </>
  );

  const base =
    "group @container flex min-h-[128px] min-w-0 flex-col rounded-2xl border border-line-subtle bg-surface p-4 text-left sm:p-5";

  if (item.onClick) {
    return (
      <button
        type="button"
        onClick={item.onClick}
        aria-label={item.actionLabel}
        className={cn(base, "hover:border-line hover:bg-surface-2 active:scale-[0.99]")}
      >
        {body}
      </button>
    );
  }
  return <div className={base}>{body}</div>;
}

/** Píldora de estado: punto + palabra (nunca solo color). */
export function StatusPill({
  tone = "sched",
  children,
  className,
}: {
  tone?: "success" | "warning" | "danger" | "sched" | "brand";
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<string, string> = {
    success: "bg-success-bg text-success",
    warning: "bg-warning-bg text-warning",
    danger: "bg-danger-bg text-danger",
    sched: "bg-sched-bg text-sched",
    brand: "bg-brand-soft text-brand-ink",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
        styles[tone],
        className,
      )}
    >
      <span className="m-dot" data-tone={tone === "sched" ? undefined : tone} aria-hidden="true" />
      {children}
    </span>
  );
}

/** Estado vacío que ocupa su espacio y guía a la primera acción. */
export function EmptyBlock({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-12 text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2 text-ink-muted">
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden={true} />
        </span>
      ) : null}
      <p className="m-h3 text-ink">{title}</p>
      {description ? <p className="mt-1.5 max-w-[48ch] text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
