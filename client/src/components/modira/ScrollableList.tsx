import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Lista que enseña como máximo `visible` elementos y deja el resto a un
 * desplazamiento vertical propio. La altura se mide sobre los elementos reales
 * (no se supone una altura fija), así que el corte cae siempre al final del
 * quinto elemento aunque cada uno ocupe distinto.
 *
 * Cuando hay más, se ve: degradado en el borde inferior y una línea
 * «Desliza para ver N más» (un desbordamiento oculto necesita una pista visible).
 */
export function ScrollableList({
  children,
  total,
  visible = 5,
  label,
  className,
  listClassName,
  as: Tag = "div",
}: {
  children: ReactNode;
  /** Número de elementos de la lista. */
  total: number;
  visible?: number;
  /** Nombre accesible de la región desplazable. */
  label: string;
  /** Clases del contenedor exterior (borde, radio, fondo). */
  className?: string;
  /** Clases de la lista (separadores, espaciado). */
  listClassName?: string;
  as?: "div" | "ol" | "ul";
}) {
  const listRef = useRef<HTMLElement | null>(null);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const [atEnd, setAtEnd] = useState(false);
  const overflowing = total > visible;

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list || !overflowing) {
      setMaxHeight(null);
      return;
    }
    const items = Array.from(list.children) as HTMLElement[];
    const last = items[Math.min(visible, items.length) - 1];
    if (!last) return;
    const listTop = list.getBoundingClientRect().top - list.scrollTop;
    const bottom = last.getBoundingClientRect().bottom - listTop;
    const paddingBottom = Number.parseFloat(getComputedStyle(list).paddingBottom) || 0;
    setMaxHeight(Math.ceil(bottom + paddingBottom));
  }, [overflowing, visible]);

  const updateEnd = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    setAtEnd(list.scrollTop + list.clientHeight >= list.scrollHeight - 2);
  }, []);

  useLayoutEffect(() => {
    measure();
    updateEnd();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      measure();
      updateEnd();
    });
    observer.observe(list);
    Array.from(list.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, updateEnd, children]);

  const style: CSSProperties | undefined = overflowing && maxHeight ? { maxHeight } : undefined;
  const hidden = Math.max(0, total - visible);

  return (
    <div>
      <div className={cn("relative", className)}>
        <Tag
          ref={(node: HTMLElement | null) => {
            listRef.current = node;
          }}
          className={cn(overflowing && "overflow-y-auto overscroll-contain", listClassName)}
          style={style}
          onScroll={overflowing ? updateEnd : undefined}
          {...(overflowing
            ? { tabIndex: 0, role: Tag === "div" ? "region" : undefined, "aria-label": `${label}: ${total} elementos, desplazable` }
            : {})}
        >
          {children}
        </Tag>
        {overflowing && !atEnd ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 rounded-b-[inherit] bg-gradient-to-t from-surface to-transparent"
          />
        ) : null}
      </div>
      {overflowing ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted" aria-hidden="true">
          <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
          {atEnd ? `Mostrando los ${total}` : `Desliza para ver ${hidden} más · ${total} en total`}
        </p>
      ) : null}
    </div>
  );
}
