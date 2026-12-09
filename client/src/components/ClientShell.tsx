import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link, useLocation } from "wouter";
import {
  BriefcaseBusiness,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Receipt,
  UserRound,
  X,
} from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";
import { ModiraLogo } from "@/components/modira/ModiraLogo";
import { MenuAccentRadios, MenuThemeRadios } from "@/components/modira/ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import ClientFloatingActions from "@/components/ClientFloatingActions";
import { useClientAttention, type ClientAttention } from "@/hooks/useClientAttention";

type NavItem = {
  label: string;
  short?: string;
  path: string;
  icon: typeof LayoutDashboard;
  badge?: keyof ClientAttention;
  badgeLabel?: string;
};

/**
 * Destinos del área de cliente (los mismos de siempre). "Mi perfil" y
 * "Ayuda" son secciones de la página de inicio y viven en el menú de cuenta.
 */
const NAV_ITEMS: NavItem[] = [
  { label: "Resumen", path: "/area-cliente", icon: LayoutDashboard },
  { label: "Proyectos", path: "/area-cliente/proyectos", icon: BriefcaseBusiness },
  {
    label: "Presupuestos",
    path: "/area-cliente/presupuestos",
    icon: FileText,
    badge: "quotations",
    badgeLabel: "pendientes de respuesta",
  },
  {
    label: "Facturación",
    short: "Facturas",
    path: "/area-cliente/facturacion",
    icon: Receipt,
    badge: "invoices",
    badgeLabel: "pendientes de pago",
  },
  { label: "Mantenimiento", path: "/area-cliente/mantenimiento", icon: ClipboardList },
  { label: "Documentos", path: "/area-cliente/documentos", icon: FolderOpen },
  { label: "Soporte", path: "/area-cliente/soporte", icon: LifeBuoy },
];

/** Barra inferior en móvil y tableta: las cuatro secciones más usadas + "Más". */
const TAB_PATHS = [
  "/area-cliente",
  "/area-cliente/proyectos",
  "/area-cliente/facturacion",
  "/area-cliente/soporte",
];

const isActive = (path: string, location: string) =>
  path === "/area-cliente"
    ? location === "/area-cliente"
    : location === path || location.startsWith(`${path}/`);

const initialsFrom = (value: string) => {
  const clean = value.split("@")[0].replace(/[._-]+/g, " ").trim();
  if (!clean) return "M";
  const parts = clean.split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : clean.slice(0, 2)).toUpperCase();
};

function NavBadge({ count, label }: { count: number; label?: string }) {
  if (count <= 0) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className="m-mono ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-warning-bg px-1.5 text-[10px] tracking-normal text-warning"
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">
        {`, ${count} ${label ?? "pendientes"}`}
      </span>
    </>
  );
}

/**
 * ============================================================
 * ARMAZÓN DE MODIRA CLIENT
 * ============================================================
 * Escritorio (≥ 1024 px): navegación lateral fija + barra superior
 * translúcida con calendario, notificaciones y cuenta.
 * Móvil y tableta: barra superior + barra de pestañas inferior al
 * alcance del pulgar; el resto de secciones en el panel "Más".
 * Al cambiar de página el contenido entra con un desvanecido breve.
 */
export default function ClientShell({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { user, signOut } = useAuth();
  const attention = useClientAttention();
  const [moreOpen, setMoreOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const accountName =
    (typeof metadata.empresa === "string" && metadata.empresa.trim()) ||
    (typeof metadata.nombre === "string" && metadata.nombre.trim()) ||
    user?.email ||
    "Mi cuenta";

  const currentItem = NAV_ITEMS.find((item) => isActive(item.path, location));

  // Entrada de página: 200 ms, sin transformar nada al terminar.
  useEffect(() => {
    const el = mainRef.current;
    if (!el || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    el.animate?.(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [location]);

  // El panel "Más" se cierra al navegar.
  useEffect(() => setMoreOpen(false), [location]);


  /** Secciones de la página de inicio (#perfil, #ayuda). */
  const goToSection = (hash: string) => {
    setMoreOpen(false);
    const scroll = () => {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return true;
      }
      return false;
    };
    if (location === "/area-cliente" && scroll()) return;
    setLocation(`/area-cliente${hash}`);
    // La página de inicio carga datos antes de pintar sus secciones.
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (scroll() || attempts > 40) window.clearInterval(timer);
    }, 100);
  };

  const handleLogout = async () => {
    const result = await signOut();
    if (result.success) setLocation("/");
  };

  const navLink = (item: NavItem, variant: "side" | "sheet") => {
    const active = isActive(item.path, location);
    const Icon = item.icon;
    const count = item.badge ? attention[item.badge] : 0;
    return (
      <li key={item.path}>
        <Link
          href={item.path}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium",
            variant === "side" ? "min-h-[38px]" : "min-h-12 text-[15px]",
            active
              ? "bg-nav-active text-brand-ink"
              : "text-ink-muted hover:bg-[var(--m-nav-hover)] hover:text-ink",
          )}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">{item.label}</span>
          <NavBadge count={count} label={item.badgeLabel} />
        </Link>
      </li>
    );
  };

  // modal={false}: el modo modal de Radix bloquea el scroll del body y, con la
  // página desplazada, el salto de scroll dejaba el menú fuera de pantalla con
  // el resto de la página sin poder pulsarse. Igual que calendario y avisos.
  const accountMenu = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="flex h-11 items-center gap-2.5 rounded-full border border-line-subtle bg-surface pl-1 pr-3 text-left hover:border-line hover:bg-surface-2 data-[state=open]:border-line"
        aria-label={`Menú de la cuenta de ${accountName}`}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-on-brand"
        >
          {initialsFrom(accountName)}
        </span>
        <span className="hidden max-w-[180px] truncate text-[13px] font-semibold text-ink md:inline">
          {accountName}
        </span>
        <ChevronDown className="h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[288px] rounded-2xl p-1.5">
        <DropdownMenuLabel className="px-2.5 py-2">
          <span className="block truncate text-[14px] font-semibold text-ink">{accountName}</span>
          {user?.email && user.email !== accountName ? (
            <span className="block truncate text-xs font-normal text-ink-muted">{user.email}</span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11 rounded-lg" onSelect={() => goToSection("#perfil")}>
          <UserRound className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Mi perfil y empresa
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 rounded-lg" onSelect={() => goToSection("#ayuda")}>
          <CircleHelp className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Ayuda
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="space-y-3 px-2.5 py-2">
          <div>
            <p className="m-mono mb-2 text-ink-muted" aria-hidden="true">Tema</p>
            <MenuThemeRadios className="w-full" />
          </div>
          <div>
            <p className="m-mono mb-2 text-ink-muted" aria-hidden="true">Color principal</p>
            <MenuAccentRadios />
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="min-h-11 rounded-lg text-danger focus:text-danger"
          onSelect={() => void handleLogout()}
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div data-app="client" className="min-h-dvh bg-canvas text-ink">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[1090] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-ink focus:shadow-md"
      >
        Saltar al contenido
      </a>

      {/* Navegación lateral (escritorio) */}
      <aside
        aria-label="Barra lateral"
        className="fixed inset-y-0 left-0 z-40 hidden w-[var(--m-sidebar-w)] flex-col border-r border-line-subtle bg-band lg:flex"
      >
        <div className="flex h-[72px] shrink-0 items-center px-5">
          <Link href="/area-cliente" aria-label="Modira · Resumen" className="flex h-11 items-center rounded-lg">
            <ModiraLogo size={28} />
          </Link>
        </div>
        <nav aria-label="Secciones del área de cliente" className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="m-mono px-3 pb-2 pt-3 text-ink-faint">Tu cuenta</p>
          <ul className="flex flex-col gap-0.5">{NAV_ITEMS.map((item) => navLink(item, "side"))}</ul>
        </nav>
        <div className="shrink-0 border-t border-line-subtle p-3">
          <button
            type="button"
            onClick={() => goToSection("#ayuda")}
            className="flex min-h-[38px] w-full items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium text-ink-muted hover:bg-[var(--m-nav-hover)] hover:text-ink"
          >
            <CircleHelp className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            Ayuda
          </button>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-[var(--m-sidebar-w)]">
        {/* Barra superior */}
        <header className="m-topbar sticky top-0 z-30 border-b border-line-subtle bg-[var(--m-glass)] backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-10">
            <Link
              href="/area-cliente"
              aria-label="Modira · Resumen"
              className="flex h-11 shrink-0 items-center rounded-lg lg:hidden"
            >
              <ModiraLogo size={24} />
            </Link>
            <p className="m-mono hidden truncate text-ink-muted lg:block" aria-hidden="true">
              Área de cliente{currentItem ? ` · ${currentItem.label}` : ""}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <ClientFloatingActions />
              {accountMenu}
            </div>
          </div>
        </header>

        <main
          id="contenido"
          ref={mainRef}
          tabIndex={-1}
          className="m-shell-main min-w-0 flex-1 pb-[calc(76px+env(safe-area-inset-bottom))] outline-none lg:pb-0"
        >
          {children}
        </main>
      </div>

      {/* Barra de pestañas (móvil y tableta) */}
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line-subtle bg-[var(--m-glass)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid h-[68px] max-w-xl grid-cols-5 px-1">
          {TAB_PATHS.map((path) => {
            const item = NAV_ITEMS.find((entry) => entry.path === path)!;
            const active = isActive(item.path, location);
            const Icon = item.icon;
            const count = item.badge ? attention[item.badge] : 0;
            return (
              <li key={path} className="flex">
                <Link
                  href={item.path}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium",
                    active ? "text-brand-ink" : "text-ink-muted hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "relative flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      active && "bg-nav-active",
                    )}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
                    {count > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 right-1 h-2 w-2 rounded-full bg-warning-dot ring-2 ring-[var(--m-canvas)]"
                      />
                    ) : null}
                  </span>
                  {item.short ?? item.label}
                  {count > 0 ? <span className="sr-only">{`, ${count} ${item.badgeLabel ?? "pendientes"}`}</span> : null}
                </Link>
              </li>
            );
          })}
          <li className="flex">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-haspopup="dialog"
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium",
                !TAB_PATHS.some((path) => isActive(path, location)) ? "text-brand-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              <span
                className={cn(
                  "relative flex h-7 w-12 items-center justify-center rounded-full",
                  !TAB_PATHS.some((path) => isActive(path, location)) && "bg-nav-active",
                )}
              >
                <Menu className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
                {attention.quotations > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 right-1 h-2 w-2 rounded-full bg-warning-dot ring-2 ring-[var(--m-canvas)]"
                  />
                ) : null}
              </span>
              Más
            </button>
          </li>
        </ul>
      </nav>

      {/* Panel "Más" (móvil y tableta): diálogo Radix con foco atrapado y retorno de foco */}
      <DialogPrimitive.Root open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="m-fade-in fixed inset-0 z-[60] bg-scrim lg:hidden" />
          <DialogPrimitive.Content
            id="client-more-panel"
            aria-describedby={undefined}
            className="m-sheet-up fixed inset-x-0 bottom-0 z-[61] max-h-[85dvh] overflow-y-auto rounded-t-[24px] border-t border-line-subtle bg-surface px-3 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 outline-none lg:hidden"
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
            <div className="flex items-center justify-between px-3 pb-2">
              <DialogPrimitive.Title className="m-mono text-ink-muted">Todas las secciones</DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label="Cerrar"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
            <nav aria-label="Todas las secciones">
              <ul className="flex flex-col gap-0.5">{NAV_ITEMS.map((item) => navLink(item, "sheet"))}</ul>
            </nav>
            <div className="mt-2 border-t border-line-subtle pt-2">
              <ul className="flex flex-col gap-0.5">
                <li>
                  <button
                    type="button"
                    onClick={() => goToSection("#perfil")}
                    className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium text-ink-muted hover:bg-[var(--m-nav-hover)] hover:text-ink"
                  >
                    <UserRound className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    Mi perfil y empresa
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToSection("#ayuda")}
                    className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium text-ink-muted hover:bg-[var(--m-nav-hover)] hover:text-ink"
                  >
                    <CircleHelp className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    Ayuda
                  </button>
                </li>
              </ul>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
