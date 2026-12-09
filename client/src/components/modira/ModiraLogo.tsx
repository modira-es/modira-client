import { cn } from "@/lib/utils";

/**
 * Símbolo de Modira vectorizado a partir del archivo original
 * (caja 1:1, trazo 1/10 del lado, cúpula al 55 % de la altura,
 * encuentro al 48 %). Un solo trazado plano: se recolorea con
 * `currentColor`, nunca con colores semánticos.
 */
export const MODIRA_SYMBOL_PATH =
  "M0 0H1000V97H111A389 353 0 0 0 500 450A500 550 0 0 1 1000 1000H0A500 550 0 0 1 324 483A500 514 0 0 1 0 0Z";

export function ModiraSymbol({
  size = 24,
  className,
  title,
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 1000 1000"
      width={size}
      height={size}
      className={cn("block shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <path d={MODIRA_SYMBOL_PATH} fill="currentColor" />
    </svg>
  );
}

/**
 * Lockup horizontal: símbolo + MODIRA en Highway Gothic Plus 30.
 * Proporciones fijas de la guía: nombre a 0,525·H, separación 0,34·H.
 * - "principal": Azul MODIRA #173B8F en claro, hueso #EEF0EC en oscuro.
 * - "inversa": hueso sobre la banda oscura.
 * Nunca el color primario elegido ni un color de estado.
 */
export function ModiraLogo({
  size = 28,
  variant = "principal",
  showWordmark = true,
  className,
}: {
  size?: number;
  variant?: "principal" | "inversa";
  showWordmark?: boolean;
  className?: string;
}) {
  const color =
    variant === "inversa" ? "text-logo-inverse" : "text-logo";

  return (
    <span
      className={cn("inline-flex items-center", color, className)}
      style={{ gap: Math.round(size * 0.34), padding: 0 }}
    >
      <ModiraSymbol size={size} title={showWordmark ? undefined : "Modira"} />
      {showWordmark ? (
        <span
          className="modira-wordmark leading-none"
          translate="no"
          style={{ fontSize: Math.round(size * 0.525), marginTop: size * 0.04 }}
        >
          MODIRA
        </span>
      ) : null}
    </span>
  );
}
