import { useId, useState, type ComponentType, type ReactNode } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  CirclePause,
  ClipboardList,
  Clock3,
  FolderKanban,
  History,
  Loader2,
  OctagonAlert,
  RefreshCw,
  ScanSearch,
  ScrollText,
  ShieldCheck,
  Workflow,
  Wrench,
} from "lucide-react";

import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { EmptyBlock, StatGrid, StatusPill, type StatItem } from "@/components/modira/PageKit";
import { ProgressBar } from "@/components/modira/Motion";
import {
  activityLabel,
  automationCoverageText,
  careCancellationText,
  contractRenewalInfo,
  formatDay,
  formatMinutes,
  formatRelative,
  formatShortDay,
  healthInfo,
  hoursToMinutes,
  interventionLabel,
  isCurrentCoverage,
  lifecycleInfo,
  needsAttention,
  periodLabel,
  plural,
  type AutomationHealth,
  type ServiceAutomation,
  type ServiceCoverage,
  type ServiceOverview,
  type ServicePeriod,
  type Tone,
} from "@/components/maintenance/serviceOverview";

/**
 * ============================================================
 * SEGUIMIENTO DEL SERVICIO (mantenimiento y garantía)
 * ============================================================
 * Vista de cliente de get_client_service_overview(): una ficha por
 * cobertura (vigencia, consumo del periodo, historial, trabajos, registro
 * de horas y condiciones) y el estado de sus automatizaciones. No inventa
 * datos: si algo no existe, lo dice.
 */

type IconType = ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;

const toneText: Record<Tone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  sched: "text-ink-2",
  brand: "text-brand-ink",
};
const toneBg: Record<Tone, string> = {
  success: "bg-success-bg",
  warning: "bg-warning-bg",
  danger: "bg-danger-bg",
  sched: "bg-surface-2",
  brand: "bg-brand-soft",
};

/* ------------------------------------------------------------------------ */
/* Piezas pequeñas                                                          */
/* ------------------------------------------------------------------------ */

function SubTitle({ icon: Icon, children, aside }: { icon: IconType; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h4 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
        <Icon className="h-4 w-4 shrink-0 text-brand-ink" strokeWidth={1.8} aria-hidden={true} />
        {children}
      </h4>
      {aside ? <div className="text-[12px] text-ink-muted">{aside}</div> : null}
    </div>
  );
}

/** Disclosure accesible: botón con aria-expanded que controla su panel. */
function Disclosure({
  icon: Icon,
  title,
  meta,
  children,
  defaultOpen = false,
}: {
  icon: IconType;
  title: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="rounded-xl border border-line-subtle">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-4 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Icon className="h-4 w-4 shrink-0 text-brand-ink" strokeWidth={1.8} aria-hidden={true} />
        <span className="min-w-0 flex-1 text-[13px] font-semibold text-ink">{title}</span>
        {meta ? <span className="hidden shrink-0 text-[12px] text-ink-muted sm:inline">{meta}</span> : null}
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")}
          strokeWidth={1.8}
          aria-hidden={true}
        />
      </button>
      <div id={panelId} hidden={!open} className="border-t border-line-subtle px-4 py-3">
        {children}
      </div>
    </div>
  );
}

function ShowMoreButton({ shown, total, onClick, noun }: { shown: number; total: number; onClick: () => void; noun: string }) {
  if (shown >= total) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[12px] font-semibold text-brand-ink hover:bg-surface-2"
    >
      <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} aria-hidden={true} />
      Ver más {noun} ({total - shown} restantes)
    </button>
  );
}

function CoverageTypeBadge({ type }: { type: ServiceCoverage["coverage_type"] }) {
  const warranty = type === "warranty";
  const Icon = warranty ? ShieldCheck : Wrench;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold",
        warranty ? "border-line bg-surface-2 text-ink-2" : "border-brand-line bg-brand-soft text-brand-ink",
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden={true} />
      {warranty ? "Garantía" : "Mantenimiento"}
    </span>
  );
}

const HEALTH_ICON: Record<AutomationHealth, IconType> = {
  healthy: CheckCircle2,
  warning: AlertTriangle,
  failing: OctagonAlert,
  inactive: CirclePause,
  review: ScanSearch,
  unknown: CircleHelp,
};

function HealthBadge({ health }: { health: ServiceAutomation["health"] }) {
  const info = healthInfo(health);
  const Icon = HEALTH_ICON[(health ?? "unknown") as AutomationHealth] ?? CircleHelp;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-start gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        toneBg[info.tone],
        toneText[info.tone],
      )}
    >
      <Icon className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden={true} />
      <span className="[overflow-wrap:anywhere]">{info.label}</span>
    </span>
  );
}

/* ------------------------------------------------------------------------ */
/* Vigencia / renovación                                                    */
/* ------------------------------------------------------------------------ */

function validityLine(coverage: ServiceCoverage): { text: ReactNode; note?: string; tone: Tone } {
  if (coverage.lifecycle === "upcoming" && coverage.starts_on) {
    return { text: `Empieza el ${formatDay(coverage.starts_on)}`, tone: "sched" };
  }
  if (["expired", "cancelled", "completed"].includes(coverage.lifecycle)) {
    return {
      text: coverage.ends_on ? `Finalizó el ${formatDay(coverage.ends_on)}` : "Este servicio ya no está activo",
      tone: "sched",
    };
  }

  if (coverage.coverage_type === "warranty") {
    if (!coverage.ends_on) return { text: "Garantía sin fecha de fin", tone: "success" };
    const days = coverage.days_to_end ?? 0;
    const left =
      days > 1 ? `quedan ${days} días` : days === 1 ? "queda 1 día" : days === 0 ? "hoy es el último día" : null;
    return {
      text: `Garantía hasta el ${formatDay(coverage.ends_on)}${left ? ` · ${left}` : ""}`,
      tone: coverage.lifecycle === "expiring" ? "warning" : "success",
    };
  }

  // Mantenimiento: la renovación o el fin vienen del contrato.
  const contract = coverage.contract;
  if (contract) {
    const renewal = contractRenewalInfo(contract, coverage.ends_on);
    if (renewal.kind === "cancelling") {
      return { text: `Baja programada. ${careCancellationText(renewal.date, formatDay)}`, tone: "warning" };
    }
    if ((contract.estado ?? "").toLowerCase() === "pausado") {
      return { text: "Contrato en pausa", tone: "warning" };
    }
    if (renewal.kind === "pending") {
      return {
        text: "Renovación pendiente de confirmar",
        note: `Último periodo registrado hasta el ${formatDay(renewal.date)}`,
        tone: "sched",
      };
    }
    if (renewal.kind === "renews" && (contract.estado ?? "").toLowerCase() === "activo") {
      return { text: `Se renueva el ${formatDay(renewal.date)}`, tone: "success" };
    }
  }
  if (coverage.ends_on) return { text: `Vigente hasta el ${formatDay(coverage.ends_on)}`, tone: "success" };
  return {
    text: coverage.starts_on ? `Vigente desde el ${formatDay(coverage.starts_on)}` : "Vigente",
    tone: "success",
  };
}

/* ------------------------------------------------------------------------ */
/* Consumo del periodo                                                      */
/* ------------------------------------------------------------------------ */

const HOURS_MODELS = ["hours_per_period", "hours_pool"];

function allowanceSummary(coverage: ServiceCoverage) {
  const a = coverage.allowance;
  if (!a?.model) return null;
  const period = periodLabel(a.period);
  const rollover = a.rollover ? "" : " · las horas no usadas no se acumulan";
  switch (a.model) {
    case "hours_per_period":
      return `${formatMinutes(hoursToMinutes(a.hours))} ${period ?? "por periodo"}${rollover}`;
    case "hours_pool":
      return `Bolsa de ${formatMinutes(hoursToMinutes(a.hours))} para toda la vigencia`;
    case "interventions_per_period":
      return `${plural(Number(a.interventions ?? 0), "intervención", "intervenciones")} ${period ?? "por periodo"}`;
    case "unlimited":
      return "Sin límite de horas";
    case "custom":
      return "Condiciones personalizadas";
    default:
      return "Sin bolsa de horas definida";
  }
}

function PeriodConsumption({ coverage }: { coverage: ServiceCoverage }) {
  const cp = coverage.current_period;
  if (!cp) {
    return (
      <p className="rounded-xl border border-dashed border-line px-4 py-4 text-[13px] text-ink-muted">
        No hay ningún periodo de consumo abierto hoy. Cuando empiece el siguiente, verás aquí las horas.
      </p>
    );
  }
  const model = cp.allowance_model ?? coverage.allowance?.model ?? "none";
  const counted = Number(cp.minutes_counted ?? 0);
  const total = Number(cp.minutes_total ?? 0);
  const notCounted = Math.max(0, total - counted);
  const range = `Periodo del ${formatShortDay(cp.period_start)} al ${formatShortDay(cp.period_end)}`;
  const minutesFormat = (n: number) => formatMinutes(n);

  let items: StatItem[];
  let bar: ReactNode = null;
  let line: ReactNode = null;

  if (HOURS_MODELS.includes(model) && cp.allowance_hours != null) {
    const included = hoursToMinutes(cp.allowance_hours);
    const carried = hoursToMinutes(cp.carried_over_hours);
    const available = included + carried;
    const remaining = cp.remaining_minutes ?? available - counted;
    const exceeded = remaining < 0;
    items = [
      {
        label: "Horas restantes",
        value: Math.max(0, remaining),
        format: minutesFormat,
        lead: true,
        icon: Clock3,
        detail: exceeded ? `Has superado las horas incluidas en ${formatMinutes(-remaining)}` : `De ${formatMinutes(available)} disponibles`,
      },
      { label: "Consumidas", value: counted, format: minutesFormat, detail: "Descuentan de tus horas" },
      {
        // Las horas de Modira Care no se acumulan (condiciones 3.1; la BD lo impide desde la 255).
        label: "Incluidas este periodo",
        display: carried > 0 ? `${formatMinutes(included)} + ${formatMinutes(carried)}` : formatMinutes(included),
        detail: carried > 0 ? "Incluye horas de un ajuste del periodo anterior" : "Las horas no usadas no pasan al periodo siguiente",
      },
    ];
    bar = (
      <ProgressBar
        value={counted}
        max={available > 0 ? available : 1}
        label={`Consumo del periodo: ${formatMinutes(counted)} de ${formatMinutes(available)}`}
      />
    );
    line = `${formatMinutes(counted)} de ${formatMinutes(available)} consumidas`;
  } else if (model === "interventions_per_period" && cp.allowance_interventions != null) {
    const included = Number(cp.allowance_interventions);
    const done = Number(cp.interventions_done ?? 0);
    const remaining = cp.remaining_interventions ?? included - done;
    items = [
      {
        label: "Intervenciones restantes",
        value: Math.max(0, remaining),
        lead: true,
        icon: Wrench,
        detail: remaining < 0 ? `Has superado las intervenciones incluidas en ${-remaining}` : `De ${included} incluidas`,
      },
      { label: "Realizadas", value: done, detail: "En este periodo" },
      { label: "Tiempo dedicado", value: total, format: minutesFormat, detail: "Horas trabajadas en el periodo" },
    ];
    bar = <ProgressBar value={done} max={included > 0 ? included : 1} label={`Intervenciones: ${done} de ${included}`} />;
    line = `${done} de ${included} intervenciones realizadas`;
  } else {
    const text =
      model === "unlimited" ? "Sin límite de horas" : model === "custom" ? "Condiciones personalizadas" : "Sin bolsa de horas definida";
    items = [
      { label: "Horas dedicadas", value: total, format: minutesFormat, lead: true, icon: Clock3, detail: "En este periodo" },
      { label: "Bolsa de horas", display: <span className="block min-w-0 text-[clamp(16px,9cqi,22px)] leading-tight [overflow-wrap:anywhere] whitespace-normal">{text}</span>, detail: "No hay un máximo de horas que descontar" },
    ];
  }

  return (
    <div>
      <StatGrid items={items} label="Consumo del periodo actual" className={cn("mb-4", items.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3 [&>*:nth-child(3):last-child]:col-span-2 lg:[&>*:nth-child(3):last-child]:col-span-1")} />
      {bar ? (
        <div className="space-y-2">
          {bar}
          <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[12px] text-ink-muted">
            <span>{line}</span>
            <span>{range}</span>
          </p>
        </div>
      ) : (
        <p className="text-[12px] text-ink-muted">{range}</p>
      )}
      {notCounted > 0 && HOURS_MODELS.includes(model) ? (
        <p className="mt-2 text-[12px] text-ink-muted">
          Además, {formatMinutes(notCounted)} de trabajo este periodo no descuentan de tus horas.
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Historial de periodos                                                    */
/* ------------------------------------------------------------------------ */

function PeriodHistory({ coverage }: { coverage: ServiceCoverage }) {
  const [limit, setLimit] = useState(4);
  const current = coverage.current_period?.period_start;
  const periods = (coverage.periods ?? []).filter((p) => p.period_start !== current);
  return (
    <div className="min-w-0">
      <SubTitle icon={History}>Periodos anteriores</SubTitle>
      {periods.length === 0 ? (
        <p className="text-[13px] text-ink-muted">Todavía no hay periodos anteriores.</p>
      ) : (
        <>
          <ul className="divide-y divide-line-subtle rounded-xl border border-line-subtle">
            {periods.slice(0, limit).map((p) => (
              <PeriodRow key={p.period_start} period={p} />
            ))}
          </ul>
          <ShowMoreButton shown={limit} total={periods.length} onClick={() => setLimit(periods.length)} noun="periodos" />
        </>
      )}
    </div>
  );
}

function PeriodRow({ period: p }: { period: ServicePeriod }) {
  const counted = Number(p.minutes_counted ?? 0);
  let usage: string;
  let extra: string | null = null;
  if (p.allowance_hours != null) {
    const available = hoursToMinutes(p.allowance_hours) + hoursToMinutes(p.carried_over_hours);
    usage = `${formatMinutes(counted)} de ${formatMinutes(available)}`;
    if (Number(p.carried_over_hours ?? 0) > 0) extra = `incluye ${formatMinutes(hoursToMinutes(p.carried_over_hours))} de un ajuste`;
    if (counted > available) extra = `superado en ${formatMinutes(counted - available)}`;
  } else if (p.allowance_interventions != null) {
    usage = `${Number(p.interventions_done ?? 0)} de ${p.allowance_interventions} intervenciones`;
  } else {
    usage = `${formatMinutes(Number(p.minutes_total ?? 0))} dedicadas`;
  }
  return (
    <li className="flex flex-col gap-0.5 px-3.5 py-2.5">
      <span className="text-[12px] text-ink-muted">
        {formatShortDay(p.period_start)} – {formatShortDay(p.period_end)}
      </span>
      <span className="text-[13px] font-medium text-ink">
        {usage}
        {extra ? <span className="font-normal text-ink-muted"> · {extra}</span> : null}
      </span>
    </li>
  );
}

/* ------------------------------------------------------------------------ */
/* Trabajos realizados                                                      */
/* ------------------------------------------------------------------------ */

function TaskList({ coverage }: { coverage: ServiceCoverage }) {
  const [limit, setLimit] = useState(4);
  const tasks = coverage.tasks ?? [];
  const inProgress = Number(coverage.tasks_in_progress ?? 0);
  return (
    <div className="min-w-0">
      <SubTitle
        icon={ClipboardList}
        aside={inProgress > 0 ? <StatusPill tone="success">{plural(inProgress, "trabajo en curso", "trabajos en curso")}</StatusPill> : null}
      >
        Trabajos realizados
      </SubTitle>
      {tasks.length === 0 ? (
        <p className="text-[13px] text-ink-muted">
          {inProgress > 0
            ? "Todavía no hay trabajos terminados. Cuando terminemos los que están en curso, aparecerán aquí con su resultado."
            : "Todavía no hay trabajos registrados en este servicio."}
        </p>
      ) : (
        <>
          <ul className="space-y-2.5">
            {tasks.slice(0, limit).map((task) => (
              <li key={task.id} className="min-w-0 rounded-xl border border-line-subtle bg-surface px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <p className="min-w-0 flex-1 text-[13px] font-semibold text-ink [overflow-wrap:anywhere]">{task.title}</p>
                  <span className="inline-flex shrink-0 items-center rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                    {interventionLabel(task.intervention_type)}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-ink-muted">
                  <span>{task.done_on ? formatDay(task.done_on) : "Fecha no indicada"}</span>
                  {Number(task.minutes ?? 0) > 0 ? <span>{formatMinutes(task.minutes)} de trabajo</span> : null}
                  {task.automation_name ? (
                    <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                      <Workflow className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden={true} />
                      {task.automation_name}
                    </span>
                  ) : null}
                </p>
                {task.result ? (
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-5 text-ink-2 [overflow-wrap:anywhere]">{task.result}</p>
                ) : null}
              </li>
            ))}
          </ul>
          <ShowMoreButton shown={limit} total={tasks.length} onClick={() => setLimit((n) => n + 10)} noun="trabajos" />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Registro de horas                                                        */
/* ------------------------------------------------------------------------ */

function TimeLog({ coverage }: { coverage: ServiceCoverage }) {
  const [limit, setLimit] = useState(10);
  const entries = coverage.time_log ?? [];
  const total = entries.reduce((sum, e) => sum + Number(e.minutes ?? 0), 0);
  return (
    <Disclosure
      icon={Clock3}
      title={`Registro de horas${entries.length ? ` (${entries.length})` : ""}`}
      meta={entries.length ? `${formatMinutes(total)} registradas` : undefined}
    >
      {entries.length === 0 ? (
        <p className="text-[13px] text-ink-muted">Todavía no hay horas registradas en este servicio.</p>
      ) : (
        <>
          <ul className="divide-y divide-line-subtle">
            {entries.slice(0, limit).map((entry) => (
              <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink [overflow-wrap:anywhere]">
                    {entry.task_title || activityLabel(entry.activity_type)}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted">
                    <span>{formatShortDay(entry.work_date)}</span>
                    {entry.task_title ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activityLabel(entry.activity_type)}</span>
                      </>
                    ) : null}
                    {!entry.counts_toward_allowance ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                        <CirclePause className="h-3 w-3" strokeWidth={2} aria-hidden={true} />
                        No descuenta de tus horas
                      </span>
                    ) : null}
                  </p>
                </div>
                <p className="whitespace-nowrap text-right text-[13px] font-semibold tabular-nums text-ink">{formatMinutes(entry.minutes)}</p>
              </li>
            ))}
          </ul>
          <ShowMoreButton shown={limit} total={entries.length} onClick={() => setLimit((n) => n + 20)} noun="registros" />
        </>
      )}
    </Disclosure>
  );
}

/* ------------------------------------------------------------------------ */
/* Condiciones del servicio                                                 */
/* ------------------------------------------------------------------------ */

function Conditions({ coverage }: { coverage: ServiceCoverage }) {
  const rows = [
    { label: "Tiempo de respuesta", value: coverage.response_time },
    { label: "Horario de soporte", value: coverage.support_hours },
    { label: "Nivel de servicio (SLA)", value: coverage.sla },
    { label: "Qué incluye", value: coverage.conditions },
    { label: "Qué no incluye", value: coverage.exclusions },
  ].filter((row) => row.value && String(row.value).trim());
  return (
    <Disclosure icon={ScrollText} title="Condiciones del servicio">
      {rows.length === 0 ? (
        <p className="text-[13px] text-ink-muted">
          No hay condiciones específicas registradas para este servicio. Si tienes dudas, escríbenos desde Soporte.
        </p>
      ) : (
        <dl className="divide-y divide-line-subtle">
          {rows.map((row) => (
            <div key={row.label} className="py-2.5">
              <dt className="m-mono text-ink-muted">{row.label}</dt>
              <dd className="mt-1 whitespace-pre-wrap text-[13px] leading-5 text-ink [overflow-wrap:anywhere]">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Disclosure>
  );
}

/* ------------------------------------------------------------------------ */
/* Ficha de una cobertura                                                   */
/* ------------------------------------------------------------------------ */

function CoverageCard({ coverage }: { coverage: ServiceCoverage }) {
  const warranty = coverage.coverage_type === "warranty";
  const Icon = warranty ? ShieldCheck : Wrench;
  const lifecycle = lifecycleInfo(coverage.lifecycle);
  const validity = validityLine(coverage);
  const projects = (coverage.projects ?? []).map((p) => p.nombre).filter(Boolean) as string[];
  const allowance = allowanceSummary(coverage);
  const title = coverage.title || (warranty ? "Garantía" : coverage.contract?.plan_name || "Mantenimiento");

  return (
    <article className="min-w-0 rounded-2xl border border-line-subtle bg-surface" aria-label={`${warranty ? "Garantía" : "Mantenimiento"}: ${title}`}>
      <header className="flex flex-col gap-3 border-b border-line-subtle px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn("mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", warranty ? "bg-surface-2 text-ink-2" : "bg-brand-soft text-brand-ink")}>
            <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden={true} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CoverageTypeBadge type={coverage.coverage_type} />
              <StatusPill tone={lifecycle.tone}>{lifecycle.label}</StatusPill>
            </div>
            <h3 className="m-h3 mt-2 text-ink [overflow-wrap:anywhere]">{title}</h3>
            <p className="mt-1 flex items-start gap-1.5 text-[13px] text-ink-2">
              <FolderKanban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden={true} />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {projects.length ? (
                  <>
                    <span className="sr-only">Proyectos cubiertos: </span>
                    {projects.join(" · ")}
                  </>
                ) : (
                  "Sin proyecto asociado"
                )}
              </span>
            </p>
          </div>
        </div>
        <div className="min-w-0 sm:max-w-[46%] sm:text-right">
          <p className={cn("inline-flex items-start gap-1.5 text-[13px] font-semibold sm:justify-end", toneText[validity.tone])}>
            <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden={true} />
            <span className="[overflow-wrap:anywhere]">{validity.text}</span>
          </p>
          {validity.note ? <p className="mt-0.5 text-[12px] text-ink-muted">{validity.note}</p> : null}
          {allowance ? <p className="mt-0.5 text-[12px] text-ink-muted">{allowance}</p> : null}
        </div>
      </header>

      <div className="space-y-6 px-5 py-5 sm:px-6">
        <section aria-label="Consumo del periodo actual">
          <SubTitle icon={Clock3}>Consumo del periodo actual</SubTitle>
          <PeriodConsumption coverage={coverage} />
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <PeriodHistory coverage={coverage} />
          <TaskList coverage={coverage} />
        </div>

        <div className="space-y-3">
          <TimeLog coverage={coverage} />
          <Conditions coverage={coverage} />
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------------ */
/* Automatizaciones                                                         */
/* ------------------------------------------------------------------------ */

function AutomationFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="m-mono text-ink-muted">{label}</dt>
      <dd className="mt-1 text-[13px] leading-5 text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function AutomationsBlock({ automations }: { automations: ServiceAutomation[] }) {
  const attention = automations.filter(needsAttention).length;
  const allOk = attention === 0 && automations.some((a) => a.health === "healthy");
  const summaryTone: Tone = attention > 0 ? "warning" : allOk ? "success" : "sched";
  const SummaryIcon = attention > 0 ? AlertTriangle : allOk ? CheckCircle2 : CircleHelp;
  const summary =
    attention > 0
      ? `${attention} ${attention === 1 ? "automatización necesita" : "automatizaciones necesitan"} atención`
      : allOk
        ? "Todo funciona correctamente"
        : "Sin incidencias, pero todavía no hay datos suficientes";

  return (
    <section aria-labelledby="automations-title" className="min-w-0 rounded-2xl border border-line-subtle bg-surface">
      <header className="flex flex-col gap-2 border-b border-line-subtle px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Workflow className="h-4 w-4 shrink-0 text-brand-ink" strokeWidth={1.8} aria-hidden={true} />
          <h3 id="automations-title" className="text-[14px] font-semibold text-ink">
            Estado de tus automatizaciones
          </h3>
        </div>
        <p className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold", toneText[summaryTone])}>
          <SummaryIcon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden={true} />
          {summary}
        </p>
      </header>
      {/* Tabla principal (3.2): Automatización · Estado · Última ejecución · Mantenimiento.
          En móvil, la misma información en tarjetas (sin desplazamiento lateral). */}
      <div className="hidden sm:block">
        <table className="w-full text-[13px]">
          <caption className="sr-only">Estado, última ejecución y mantenimiento de cada automatización</caption>
          <thead>
            <tr className="border-b border-line-subtle text-left text-ink-muted">
              <th scope="col" className="px-6 py-2.5 font-medium">Automatización</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Estado</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Última ejecución</th>
              <th scope="col" className="px-6 py-2.5 font-medium">Mantenimiento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-subtle">
            {automations.map((a) => {
              const coverage = automationCoverageText(a);
              const lastRelative = formatRelative(a.last_execution_at);
              return (
                <tr key={a.id} className="align-top">
                  <th scope="row" className="px-6 py-3.5 text-left font-normal">
                    <Link
                      href={`/area-cliente/mantenimiento/automatizaciones/${a.id}`}
                      className="font-semibold text-ink underline-offset-2 hover:text-brand-ink hover:underline [overflow-wrap:anywhere]"
                    >
                      {a.name || "Automatización"}
                    </Link>
                    {a.project_name ? <span className="mt-0.5 block text-[12px] text-ink-muted">{a.project_name}</span> : null}
                  </th>
                  <td className="px-3 py-3.5">
                    <HealthBadge health={a.health} />
                    {a.open_incident ? (
                      <span className="mt-1 block text-[12px] text-ink-2">
                        Incidencia abierta{a.incident_since ? ` desde el ${formatDay(a.incident_since)}` : ""}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3.5 text-ink-2">
                    {lastRelative ? (
                      <>
                        {lastRelative}
                        {a.last_execution_ok === false ? " · con error" : a.last_execution_ok === true ? " · correcta" : ""}
                      </>
                    ) : (
                      "Sin ejecuciones todavía"
                    )}
                  </td>
                  <td className="px-6 py-3.5">
                    <span className={cn("font-medium", toneText[coverage.tone])}>{coverage.text}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line-subtle sm:hidden">
        {automations.map((a) => {
          const coverage = automationCoverageText(a);
          const lastRelative = formatRelative(a.last_execution_at);
          return (
            <li key={a.id} className="px-5 py-4">
              <Link
                href={`/area-cliente/mantenimiento/automatizaciones/${a.id}`}
                className="text-[14px] font-semibold text-ink underline-offset-2 hover:text-brand-ink hover:underline [overflow-wrap:anywhere]"
              >
                {a.name || "Automatización"}
              </Link>
              <div className="mt-2">
                <HealthBadge health={a.health} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <AutomationFact label="Última ejecución">
                  {lastRelative ? (
                    <>
                      {lastRelative}
                      {a.last_execution_ok === false ? " · con error" : ""}
                    </>
                  ) : (
                    "Sin ejecuciones todavía"
                  )}
                </AutomationFact>
                <AutomationFact label="Mantenimiento">
                  <span className={toneText[coverage.tone]}>{coverage.text}</span>
                </AutomationFact>
              </dl>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------------ */
/* Sección completa                                                         */
/* ------------------------------------------------------------------------ */

export default function ServiceFollowUp({
  data,
  loading,
  error,
  onRetry,
  className,
}: {
  data: ServiceOverview | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  className?: string;
}) {
  const coverages = data?.coverages ?? [];
  const automations = data?.automations ?? [];
  const current = coverages.filter(isCurrentCoverage);
  const past = coverages.filter((c) => !isCurrentCoverage(c));
  const updated = formatRelative(data?.generated_at);

  return (
    <section aria-labelledby="service-followup-title" className={cn("mb-10", className)}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="mb-1 m-mono text-ink-muted">Seguimiento del servicio</p>
          <h2 id="service-followup-title" className="m-h2 text-ink sm:text-[22px]">
            Horas, trabajos y estado de tu servicio
          </h2>
        </div>
        {data && !loading && updated ? <p className="text-[12px] text-ink-muted">Datos actualizados {updated}</p> : null}
      </div>

      {loading && !data ? (
        <div className="space-y-4" aria-busy="true" aria-live="polite">
          <span className="sr-only">Cargando el seguimiento del servicio</span>
          <div className="m-skeleton h-40 rounded-2xl" aria-hidden="true" />
          <div className="m-skeleton h-72 rounded-2xl" aria-hidden="true" />
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" strokeWidth={1.8} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">No se pudo cargar el seguimiento</p>
              <p className="mt-1 text-[12px] leading-5 text-ink-muted">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                disabled={loading}
                aria-busy={loading}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-subtle px-3.5 py-2 text-[12px] font-semibold text-brand-ink hover:bg-surface-2"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                Reintentar
              </button>
            </div>
          </div>
        </div>
      ) : coverages.length === 0 && automations.length === 0 ? (
        <EmptyBlock
          icon={ShieldCheck}
          title="Todavía no hay seguimiento que mostrar"
          description="Cuando nuestro equipo active el seguimiento de tu mantenimiento o de la garantía de un proyecto, aquí verás las horas disponibles, los trabajos realizados y el estado de tus automatizaciones."
          className="min-h-[320px] bg-surface"
        />
      ) : (
        <div className="m-reveal space-y-5">
          {automations.length > 0 ? <AutomationsBlock automations={automations} /> : null}

          {current.length > 0 ? (
            current.map((coverage) => <CoverageCard key={coverage.id} coverage={coverage} />)
          ) : (
            <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-[13px] text-ink-muted">
              Ahora mismo no tienes ningún mantenimiento ni garantía activos.
              {past.length ? " Abajo tienes el resumen de los que ya terminaron." : ""}
            </p>
          )}

          {past.length > 0 ? (
            <Disclosure icon={History} title={`Servicios finalizados (${past.length})`}>
              <div className="space-y-5 py-2">
                {past.map((coverage) => (
                  <CoverageCard key={coverage.id} coverage={coverage} />
                ))}
              </div>
            </Disclosure>
          ) : null}

          <p className="text-[12px] text-ink-muted">
            Las horas y los trabajos los registra el equipo de Modira. Si algo no te cuadra, escríbenos desde Soporte.
          </p>
        </div>
      )}
    </section>
  );
}
