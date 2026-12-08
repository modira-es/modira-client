import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { ACCENTS, useTheme, type Accent, type ThemePreference } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "system", label: "Sistema", icon: Monitor },
  { value: "dark", label: "Oscuro", icon: Moon },
];

/**
 * Selector de tema segmentado (Claro · Sistema · Oscuro). Por defecto, claro.
 * Grupo de radios accesible: flechas para moverse, estado anunciado.
 * `tone="navy"` para usarlo sobre la barra lateral marino.
 */
export function ThemeSegmented({
  tone = "surface",
  showLabels = false,
  className,
}: {
  tone?: "surface" | "navy";
  showLabels?: boolean;
  className?: string;
}) {
  const { preference, setPreference } = useTheme();

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const index = OPTIONS.findIndex((option) => option.value === preference);
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next = OPTIONS[(index + delta + OPTIONS.length) % OPTIONS.length];
    setPreference(next.value);
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button");
    buttons[(index + delta + OPTIONS.length) % OPTIONS.length]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Tema de la interfaz"
      onKeyDown={onKeyDown}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border p-0.5",
        tone === "navy"
          ? "border-navy-line bg-white/[0.04]"
          : "border-line bg-surface-2",
        className,
      )}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={showLabels ? undefined : `Tema ${label.toLowerCase()}`}
            title={label}
            tabIndex={selected ? 0 : -1}
            onClick={() => setPreference(value)}
            className={cn(
              "inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-[5px] px-2 text-xs font-semibold",
              tone === "navy"
                ? selected
                  ? "bg-navy-2 text-white"
                  : "text-on-navy-3 hover:bg-white/[0.06] hover:text-white"
                : selected
                  ? "bg-surface text-brand-ink shadow-sm"
                  : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {showLabels ? <span>{label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Botón solo-icono que alterna claro/oscuro (atajo rápido en barras).
 */
export function ThemeToggleButton({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => toggleTheme?.()}
      aria-label={isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      title={isDark ? "Tema claro" : "Tema oscuro"}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-muted hover:border-line-strong hover:bg-surface-2 hover:text-ink",
        className,
      )}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/*
 * Versiones para dentro de un DropdownMenu de Radix. El menú gestiona el foco
 * (solo recorre sus propios elementos con las flechas y bloquea Tab), así que
 * un radiogroup propio quedaría fuera del alcance del teclado. Estas usan
 * RadioGroup/RadioItem del menú: flechas para recorrer, Enter o Espacio para
 * elegir, y el menú no se cierra al elegir para poder comparar.
 */
const menuItemFocus =
  "outline-none data-[highlighted]:ring-2 data-[highlighted]:ring-focus data-[highlighted]:ring-offset-1 data-[highlighted]:ring-offset-surface";

export function MenuThemeRadios({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  return (
    <DropdownMenuPrimitive.RadioGroup
      aria-label="Tema de la interfaz"
      value={preference}
      onValueChange={(value) => setPreference(value as ThemePreference)}
      className={cn("flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5", className)}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <DropdownMenuPrimitive.RadioItem
          key={value}
          value={value}
          onSelect={(event) => event.preventDefault()}
          className={cn(
            "inline-flex h-8 min-w-8 flex-1 cursor-default select-none items-center justify-center gap-1.5 rounded-[5px] px-2 text-xs font-semibold",
            preference === value ? "bg-surface text-brand-ink shadow-sm" : "text-ink-muted hover:text-ink",
            menuItemFocus,
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </DropdownMenuPrimitive.RadioItem>
      ))}
    </DropdownMenuPrimitive.RadioGroup>
  );
}

export function MenuAccentRadios({ className }: { className?: string }) {
  const { accent, setAccent } = useTheme();
  return (
    <DropdownMenuPrimitive.RadioGroup
      aria-label="Color principal"
      value={accent}
      onValueChange={(value) => setAccent(value as Accent)}
      className={cn("grid grid-cols-2 gap-1.5", className)}
    >
      {ACCENTS.map(({ value, label, hint, swatch }) => {
        const selected = accent === value;
        return (
          <DropdownMenuPrimitive.RadioItem
            key={value}
            value={value}
            aria-label={hint ? `${label}, ${hint}` : label}
            onSelect={(event) => event.preventDefault()}
            className={cn(
              "flex min-h-11 cursor-default select-none items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] font-medium leading-tight",
              selected
                ? "border-brand-line bg-brand-soft text-ink"
                : "border-line-subtle text-ink-muted hover:border-line hover:text-ink",
              menuItemFocus,
            )}
          >
            <span aria-hidden="true" className="flex shrink-0 -space-x-1">
              <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: swatch.light }} />
              <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: swatch.dark }} />
            </span>
            <span className="min-w-0">
              <span className="block">{label}</span>
              {hint ? <span className="m-mono block text-[10px] leading-4 text-ink-muted">{hint}</span> : null}
            </span>
            <DropdownMenuPrimitive.ItemIndicator className="ml-auto">
              <Check className="h-4 w-4 shrink-0 text-brand-ink" strokeWidth={2} aria-hidden="true" />
            </DropdownMenuPrimitive.ItemIndicator>
          </DropdownMenuPrimitive.RadioItem>
        );
      })}
    </DropdownMenuPrimitive.RadioGroup>
  );
}
