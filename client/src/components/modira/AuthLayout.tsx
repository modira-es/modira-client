import { ModiraLogo, ModiraSymbol } from "./ModiraLogo";
import { ThemeSegmented } from "./ThemeToggle";

/**
 * Pantalla de acceso de Modira (Employee y Client).
 * - Escritorio: panel marino con el logotipo inverso (símbolo de 64 px)
 *   y el formulario a la derecha sobre superficie.
 * - Tableta y móvil: el panel se reduce a una franja superior y el
 *   formulario ocupa el ancho completo; ningún contenido se oculta.
 * Solo presentación: los formularios y su lógica no cambian.
 */
export function AuthLayout({
  audience,
  children,
}: {
  audience: "employee" | "client";
  children: React.ReactNode;
}) {
  const copy =
    audience === "employee"
      ? {
          eyebrow: "Área de empleados",
          title: "Todo el trabajo de Modira, ordenado en un solo lugar.",
          body: "Proyectos, presupuestos, facturación, soporte y equipo con los permisos de tu rol.",
        }
      : {
          eyebrow: "Área de clientes",
          title: "Tus proyectos, presupuestos y facturas, siempre a mano.",
          body: "Consulta el estado de tu trabajo con Modira y responde a lo que necesita tu atención.",
        };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas lg:flex-row">
      <aside className="relative flex shrink-0 flex-col justify-between gap-8 bg-navy px-6 py-6 text-logo-inverse sm:px-10 lg:w-[44%] lg:max-w-[560px] lg:px-14 lg:py-14">
        <div className="hidden lg:block">
          <ModiraSymbol size={64} title="Modira" />
        </div>
        <div className="lg:hidden">
          <ModiraLogo size={28} variant="inversa" />
        </div>

        <div className="hidden max-w-[420px] lg:block">
          <p className="m-overline text-on-navy-4">{copy.eyebrow}</p>
          <p className="mt-3 text-[32px] font-semibold leading-[38px] tracking-[-0.02em] text-white">
            {copy.title}
          </p>
          <p className="mt-4 text-[15px] leading-[22px] text-on-navy-2">{copy.body}</p>
          <div aria-hidden="true" className="mt-8 h-[3px] w-[72px] bg-focus" />
        </div>

        <div className="hidden items-center justify-between gap-4 lg:flex">
          <span className="modira-wordmark text-[19px] text-logo-inverse">MODIRA</span>
          <ThemeSegmented tone="navy" />
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex justify-end px-4 pt-4 sm:px-8 lg:hidden">
          <ThemeSegmented />
        </div>
        <div className="flex flex-1 items-start justify-center px-4 py-8 sm:px-8 sm:py-12 lg:items-center">
          <div className="w-full max-w-[440px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
