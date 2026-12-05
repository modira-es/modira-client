import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * ============================================================
 * DINAMISMO DEL PORTAL (sutil, veloz)
 * ============================================================
 * Mismo lenguaje que la landing (ease-out cubic-bezier(.2,.8,.2,1)),
 * pero contenido: aquí no se capta atención, se confirma un dato.
 * - Cifras: de 0 a su valor en ~650 ms al montar (al entrar en una
 *   página o al terminar de cargar); después, del valor anterior al nuevo.
 * - Barras y anillos: se llenan desde 0 en 700 ms.
 * - prefers-reduced-motion: todo aparece ya en su estado final.
 * - Lectores de pantalla: solo oyen el valor final, nunca la cuenta.
 */

const COUNT_MS = 650;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Valor numérico animado desde 0 (o desde el último valor) hasta `target`. */
export function useCountUp(target: number, duration = COUNT_MS) {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [value, setValue] = useState(() => (prefersReducedMotion() ? safeTarget : 0));
  const fromRef = useRef(prefersReducedMotion() ? safeTarget : 0);

  useEffect(() => {
    if (prefersReducedMotion() || duration <= 0) {
      fromRef.current = safeTarget;
      setValue(safeTarget);
      return;
    }
    const from = fromRef.current;
    if (from === safeTarget) {
      setValue(safeTarget);
      return;
    }
    let raf = 0;
    let start = 0;
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      const current = from + (safeTarget - from) * easeOutCubic(t);
      fromRef.current = current;
      setValue(current);
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = safeTarget;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [safeTarget, duration]);

  return value;
}

const integerFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });

/**
 * Cifra que cuenta hasta su valor. `format` recibe el valor intermedio
 * (p. ej. formatCurrency); por defecto, entero con separador es-ES.
 */
export function CountUp({
  value,
  format,
  className,
  duration,
}: {
  value: number;
  format?: (value: number) => string;
  className?: string;
  duration?: number;
}) {
  const animated = useCountUp(value, duration);
  const render = format ?? ((n: number) => integerFormat.format(Math.round(n)));
  return (
    <span className={cn("relative tabular-nums", className)}>
      <span aria-hidden="true">{render(animated)}</span>
      <span className="sr-only">{render(Number.isFinite(value) ? value : 0)}</span>
    </span>
  );
}

/**
 * Valor para barras/anillos con transición CSS: vale 0 en el primer
 * pintado y su valor real al fotograma siguiente, así la transición
 * se ve llenarse desde 0 cada vez que la pantalla se monta.
 */
export function useFillOnMount(value: number) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const mountedRef = useRef(false);
  useEffect(() => {
    if (mountedRef.current || prefersReducedMotion()) {
      setShown(value);
      return;
    }
    mountedRef.current = true;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setShown(value));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [value]);
  return shown;
}

/**
 * Barra de progreso del portal (6 px, primario por defecto).
 * `tone` solo para estados: success | warning | danger | sched.
 */
export function ProgressBar({
  value,
  max = 100,
  label,
  tone = "brand",
  className,
  size = "md",
}: {
  value: number;
  max?: number;
  label: string;
  tone?: "brand" | "success" | "warning" | "danger" | "sched";
  className?: string;
  size?: "sm" | "md";
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const shown = useFillOnMount(pct);
  const fill =
    tone === "success"
      ? "bg-success-dot"
      : tone === "warning"
        ? "bg-warning-dot"
        : tone === "danger"
          ? "bg-danger-dot"
          : tone === "sched"
            ? "bg-sched-dot"
            : "bg-brand";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn(
        "w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--m-ink)_10%,transparent)]",
        size === "sm" ? "h-1" : "h-1.5",
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]", fill)}
        style={{ width: `${shown}%` }}
      />
    </div>
  );
}

/** Contenedor que hace aparecer a sus hijos directos en cascada (30 ms). */
export function Reveal({
  children,
  className,
  as: Tag = "div",
  style,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "ul" | "ol" | "dl";
  style?: CSSProperties;
}) {
  return (
    <Tag className={cn("m-reveal", className)} style={style}>
      {children}
    </Tag>
  );
}
