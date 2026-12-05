import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { formatDay } from "@/components/maintenance/serviceOverview";

/** get_client_projects_service() (240): sin notas internas ni importes. */
type ProjectService = {
  project_id: string;
  hosting_label: string | null;
  delivered_at: string | null;
  approved_at: string | null;
  approval_method: "client" | "automatic" | "modira" | null;
  in_service_at: string | null;
  warranty_until: string | null;
  maintenance_plan: string | null;
};

const APPROVAL: Record<string, string> = {
  client: "por ti",
  automatic: "automáticamente, al terminar el plazo de revisión",
  modira: "por Modira",
};

/**
 * Ficha de servicio de un proyecto (Fase 3): modalidad de hosting, entrega,
 * aprobación, puesta en servicio, garantía y mantenimiento. Si todavía no hay
 * nada que contar (proyecto en curso sin entregar), no se muestra.
 */
export default function ProjectServiceFacts({ projectId, className }: { projectId: string; className?: string }) {
  const [row, setRow] = useState<ProjectService | null>(null);

  useEffect(() => {
    let alive = true;
    void supabase.rpc("get_client_projects_service").then(({ data, error }) => {
      if (!alive || error || !Array.isArray(data)) return;
      setRow((data as ProjectService[]).find((item) => item.project_id === projectId) ?? null);
    });
    return () => {
      alive = false;
    };
  }, [projectId]);

  if (!row || (!row.delivered_at && !row.in_service_at && !row.warranty_until && !row.maintenance_plan)) return null;

  const facts: { label: string; value: string }[] = [
    { label: "Modalidad", value: row.hosting_label ?? "Sin definir" },
    { label: "Entregado", value: row.delivered_at ? formatDay(row.delivered_at) ?? "—" : "Pendiente" },
    {
      label: "Aprobado",
      value: row.approved_at
        ? `${formatDay(row.approved_at)}${row.approval_method ? ` · ${APPROVAL[row.approval_method] ?? ""}` : ""}`
        : "Pendiente",
    },
    { label: "En servicio desde", value: row.in_service_at ? formatDay(row.in_service_at) ?? "—" : "Pendiente" },
    { label: "Garantía", value: row.warranty_until ? `Hasta el ${formatDay(row.warranty_until)}` : "Sin garantía vigente" },
    { label: "Mantenimiento", value: row.maintenance_plan ?? "No contratado" },
  ];

  return (
    <section aria-label="Servicio del proyecto" className={cn("rounded-2xl border border-line-subtle bg-surface px-5 py-4 sm:px-6", className)}>
      <h2 className="m-mono text-ink-muted">Servicio del proyecto</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="text-[12px] text-ink-muted">{fact.label}</dt>
            <dd className="mt-0.5 text-[14px] leading-5 text-ink [overflow-wrap:anywhere]">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
