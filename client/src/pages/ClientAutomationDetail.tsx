import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowLeft, BarChart3, CheckCircle2, CircleDashed, History, Loader2, RefreshCw, ShieldCheck, Workflow, XCircle } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { EmptyBlock, PageContainer, PageHeader, StatusPill } from "@/components/modira/PageKit";
import AutomationHelpButton from "@/components/maintenance/AutomationHelpButton";
import {
  formatDay,
  formatRelative,
  healthInfo,
  type SupportMode,
} from "@/components/maintenance/serviceOverview";

/** get_client_automation_detail() (240). Sin errores en bruto, nodos ni URLs. */
type ClientAutomationDetailData = {
  automation: {
    id: string;
    name: string | null;
    purpose: string | null;
    project_name: string | null;
    installed_on: string | null;
    health: string | null;
    active: boolean | null;
    last_execution_at: string | null;
    last_execution_ok: boolean | null;
  };
  warranty_until: string | null;
  maintenance: { plan_name: string | null; period_end: string | null; remaining_minutes: number | null; allowance_minutes: number | null } | null;
  support_mode: SupportMode;
  runs: { started_at: string; result: "success" | "error" | "running" | "other"; duration_seconds: number | null }[];
  incidents: { id: string; opened_at: string; status: "open" | "resolved"; resolved_at: string | null; summary: string }[];
  stats_30d: { runs: number; success_rate: number | null; avg_duration_seconds: number | null };
  usage_monthly: { month: string; runs: number; success_rate: number | null; avg_duration_seconds: number | null }[];
  open_requests: { id: string; titulo: string | null; estado: string; request_kind: string | null; created_at: string }[];
};

const RESULT = {
  success: { label: "Correcta", tone: "success" as const, icon: CheckCircle2 },
  error: { label: "Con error", tone: "danger" as const, icon: XCircle },
  running: { label: "En curso", tone: "sched" as const, icon: CircleDashed },
  other: { label: "Sin resultado", tone: "sched" as const, icon: CircleDashed },
};

const dateTime = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const monthFmt = new Intl.DateTimeFormat("es-ES", { month: "short", year: "2-digit", timeZone: "Europe/Madrid" });

const seconds = (value: number | null | undefined) =>
  value == null ? "—" : value < 60 ? `${value.toLocaleString("es-ES", { maximumFractionDigits: 1 })} s` : `${Math.round(value / 60)} min`;

function Section({ title, icon: Icon, children, className }: { title: string; icon: typeof Workflow; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-line-subtle bg-surface", className)} aria-label={title}>
      <header className="flex items-center gap-2.5 border-b border-line-subtle px-5 py-4 sm:px-6">
        <Icon className="h-4 w-4 shrink-0 text-brand-ink" strokeWidth={1.8} aria-hidden="true" />
        <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
      </header>
      <div className="px-5 py-4 sm:px-6">{children}</div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="m-mono text-ink-muted">{label}</dt>
      <dd className="mt-1 text-[14px] leading-5 text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default function ClientAutomationDetail({ id }: { id: string }) {
  const [data, setData] = useState<ClientAutomationDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: result, error: rpcError } = await supabase.rpc("get_client_automation_detail", { p_automation_id: id });
    if (rpcError) {
      setError("No hemos encontrado esta automatización o ya no está disponible para tu empresa.");
      setData(null);
    } else {
      setData(result as ClientAutomationDetailData);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const back = (
    <Link href="/area-cliente/mantenimiento" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] font-semibold text-ink hover:bg-surface-2">
      <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      Volver al seguimiento
    </Link>
  );

  if (loading && !data) {
    return (
      <PageContainer>
        <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true">
          <Loader2 className="h-7 w-7 animate-spin text-brand-ink" aria-hidden="true" />
          <span className="sr-only">Cargando la automatización</span>
        </div>
      </PageContainer>
    );
  }

  if (!data) {
    return (
      <PageContainer>
        <PageHeader eyebrow="Mantenimiento · Automatización" title="Automatización no disponible" actions={back} />
        <EmptyBlock
          icon={Workflow}
          title="No podemos mostrar esta automatización"
          description={error ?? undefined}
          className="min-h-[50vh] bg-surface"
          action={
            <button type="button" onClick={() => void load()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] font-semibold text-brand-ink hover:bg-surface-2">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reintentar
            </button>
          }
        />
      </PageContainer>
    );
  }

  const a = data.automation;
  const health = healthInfo(a.health);
  const openIncident = data.incidents.find((incident) => incident.status === "open");
  const maxRuns = Math.max(1, ...data.usage_monthly.map((m) => m.runs));
  const name = a.name || "Automatización";

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Mantenimiento · Automatización"
        title={name}
        description={a.purpose ?? undefined}
        actions={
          <>
            {back}
            <AutomationHelpButton
              automationId={a.id}
              automationName={name}
              mode={data.support_mode}
              remainingMinutes={data.maintenance?.remaining_minutes ?? null}
              openIncidentSummary={openIncident?.summary ?? null}
              onCreated={() => void load()}
            />
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Section title="Estado actual" icon={Workflow}>
            <div className="mb-4">
              <StatusPill tone={health.tone === "danger" ? "danger" : health.tone === "warning" ? "warning" : health.tone === "success" ? "success" : "sched"}>
                {health.label}
              </StatusPill>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
              <Fact label="Última ejecución">
                {formatRelative(a.last_execution_at) ?? "Sin ejecuciones"}
                {a.last_execution_ok === false ? " · con error" : a.last_execution_ok === true ? " · correcta" : ""}
              </Fact>
              <Fact label="Proyecto">{a.project_name ?? "—"}</Fact>
              <Fact label="Instalada">{a.installed_on ? formatDay(a.installed_on) : "—"}</Fact>
              <Fact label="Ejecuciones (30 días)">{data.stats_30d.runs.toLocaleString("es-ES")}</Fact>
              <Fact label="Éxito (30 días)">{data.stats_30d.success_rate != null ? `${data.stats_30d.success_rate.toLocaleString("es-ES")} %` : "—"}</Fact>
              <Fact label="Duración media">{seconds(data.stats_30d.avg_duration_seconds)}</Fact>
            </dl>
          </Section>

          <Section title="Últimas ejecuciones" icon={History}>
            {data.runs.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-ink-muted">
                Todavía no se ha ejecutado. Cuando lo haga, verás aquí cada ejecución con su resultado.
              </p>
            ) : (
              <ol className="divide-y divide-line-subtle">
                {data.runs.map((run, index) => {
                  const r = RESULT[run.result] ?? RESULT.other;
                  return (
                    <li key={`${run.started_at}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                      <span className="tabular-nums text-ink-2">{dateTime.format(new Date(run.started_at))}</span>
                      <span className="flex items-center gap-3">
                        <span className="tabular-nums text-ink-muted">{seconds(run.duration_seconds)}</span>
                        <StatusPill tone={r.tone}>{r.label}</StatusPill>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Section>

          <Section title="Consumo de los últimos 6 meses" icon={BarChart3}>
            <table className="w-full text-[13px]">
              <caption className="sr-only">Ejecuciones por mes, porcentaje de éxito y duración media</caption>
              <thead>
                <tr className="text-left text-ink-muted">
                  <th scope="col" className="pb-2 font-medium">Mes</th>
                  <th scope="col" className="pb-2 font-medium">Ejecuciones</th>
                  <th scope="col" className="pb-2 text-right font-medium">Éxito</th>
                  <th scope="col" className="pb-2 text-right font-medium">Duración</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {data.usage_monthly.map((month) => (
                  <tr key={month.month}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium capitalize text-ink">
                      {monthFmt.format(new Date(`${month.month}-15T12:00:00Z`))}
                    </th>
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <span className="h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, (month.runs / maxRuns) * 100)}%`, maxWidth: "8rem" }} aria-hidden="true" />
                        <span className="tabular-nums text-ink-2">{month.runs.toLocaleString("es-ES")}</span>
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums text-ink-2">{month.success_rate != null ? `${month.success_rate.toLocaleString("es-ES")} %` : "—"}</td>
                    <td className="py-2 text-right tabular-nums text-ink-2">{seconds(month.avg_duration_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>

        <aside className="flex min-w-0 flex-col gap-5">
          <Section title="Tu cobertura" icon={ShieldCheck}>
            <dl className="flex flex-col gap-4">
              <Fact label="Garantía">{data.warranty_until ? `Vigente hasta el ${formatDay(data.warranty_until)}` : "Sin garantía vigente"}</Fact>
              <Fact label="Mantenimiento">
                {data.maintenance ? (
                  <>
                    {data.maintenance.plan_name ?? "Contratado"}
                    {data.maintenance.remaining_minutes != null ? (
                      <span className="block text-[13px] text-ink-muted">
                        Quedan {(Math.max(0, data.maintenance.remaining_minutes) / 60).toLocaleString("es-ES", { maximumFractionDigits: 1 })} h
                        {data.maintenance.period_end ? ` hasta el ${formatDay(data.maintenance.period_end)}` : ""}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    No contratado
                    <Link href="/area-cliente/mantenimiento/planes" className="mt-1 block text-[13px] font-semibold text-brand-ink underline underline-offset-2">
                      Ver planes de mantenimiento
                    </Link>
                  </>
                )}
              </Fact>
            </dl>
          </Section>

          <Section title="Incidencias (90 días)" icon={AlertTriangle}>
            {data.incidents.length === 0 ? (
              <p className="text-[13px] text-ink-muted">Sin incidencias en los últimos 90 días.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.incidents.map((incident) => (
                  <li key={incident.id} className="rounded-lg border border-line-subtle px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] tabular-nums text-ink-muted">Abierta el {formatDay(incident.opened_at)}</span>
                      <StatusPill tone={incident.status === "open" ? "warning" : "success"}>
                        {incident.status === "open" ? "En revisión" : `Resuelta${incident.resolved_at ? ` el ${formatDay(incident.resolved_at)}` : ""}`}
                      </StatusPill>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-5 text-ink-2 [overflow-wrap:anywhere]">{incident.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {data.open_requests.length > 0 ? (
            <Section title="Tus solicitudes abiertas" icon={History}>
              <ul className="flex flex-col gap-2 text-[13px]">
                {data.open_requests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{request.titulo ?? "Solicitud"}</span>
                    <span className="text-ink-muted">Abierta · {formatDay(request.created_at)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/area-cliente/soporte" className="mt-3 inline-block text-[13px] font-semibold text-brand-ink underline underline-offset-2">
                Ver en Soporte
              </Link>
            </Section>
          ) : null}
        </aside>
      </div>
    </PageContainer>
  );
}
