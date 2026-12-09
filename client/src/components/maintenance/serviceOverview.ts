import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/lib/supabase";

/**
 * ============================================================
 * SEGUIMIENTO DEL SERVICIO · TIPOS, CARGA Y FORMATO
 * ============================================================
 * Fuente: RPC get_client_service_overview() (migración 226). La RPC ya
 * excluye notas internas, nombres de trabajadores y errores técnicos;
 * aquí solo se tipa, se carga y se traduce a textos para el cliente.
 */

export type CoverageType = "maintenance" | "warranty";
export type CoverageLifecycle =
  | "active"
  | "expiring"
  | "upcoming"
  | "paused"
  | "expired"
  | "cancelled"
  | "completed";
export type AllowanceModel =
  | "none"
  | "hours_per_period"
  | "hours_pool"
  | "interventions_per_period"
  | "unlimited"
  | "custom";

export type ServicePeriod = {
  period_start: string;
  period_end: string;
  allowance_hours: number | null;
  carried_over_hours: number | null;
  allowance_interventions: number | null;
  minutes_counted: number | null;
  minutes_total: number | null;
  interventions_done: number | null;
};

export type CurrentServicePeriod = ServicePeriod & {
  allowance_model: AllowanceModel | null;
  remaining_minutes: number | null;
  remaining_interventions: number | null;
};

export type ServiceTask = {
  id: string;
  title: string;
  intervention_type: string | null;
  result: string | null;
  done_on: string | null;
  automation_name: string | null;
  minutes: number | null;
};

export type ServiceTimeEntry = {
  id: string;
  work_date: string;
  minutes: number;
  activity_type: string | null;
  counts_toward_allowance: boolean;
  task_title: string | null;
};

export type ServiceContract = {
  id: string;
  estado: string | null;
  plan_name: string | null;
  periodicidad: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  renewal_day: number | null;
  cancel_at_period_end: boolean | null;
  cancel_effective_at: string | null;
  fecha_fin: string | null;
};

export type ServiceCoverage = {
  id: string;
  coverage_type: CoverageType;
  title: string | null;
  starts_on: string | null;
  ends_on: string | null;
  status: string | null;
  lifecycle: CoverageLifecycle;
  days_to_end: number | null;
  response_time: string | null;
  support_hours: string | null;
  sla: string | null;
  conditions: string | null;
  exclusions: string | null;
  allowance: {
    model: AllowanceModel | null;
    period: string | null;
    hours: number | null;
    interventions: number | null;
    rollover: boolean | null;
  } | null;
  projects: { id: string; nombre: string | null }[] | null;
  contract: ServiceContract | null;
  current_period: CurrentServicePeriod | null;
  periods: ServicePeriod[] | null;
  tasks: ServiceTask[] | null;
  tasks_in_progress: number | null;
  time_log: ServiceTimeEntry[] | null;
};

export type AutomationHealth = "healthy" | "warning" | "failing" | "inactive" | "unknown" | "review";

export type ServiceAutomation = {
  id: string;
  name: string | null;
  purpose: string | null;
  project_name: string | null;
  health: AutomationHealth | null;
  active: boolean | null;
  last_execution_at: string | null;
  last_execution_ok: boolean | null;
  last_success_at: string | null;
  runs_7d: number | null;
  failures_7d: number | null;
  open_incident: boolean | null;
  incident_since: string | null;
  covered_by: { coverage_type: CoverageType; title: string | null }[] | null;
  // 240 (Fase 3.1)
  installed_on?: string | null;
  warranty_until?: string | null;
  maintenance?: "active" | "none" | null;
  runs_30d?: number | null;
  success_rate_30d?: number | null;
  avg_duration_seconds_30d?: number | null;
  support_mode?: SupportMode | null;
};

/** Qué ayuda tiene una automatización según lo contratado (3.3). Lo decide el servidor. */
export type SupportMode = "warranty" | "maintenance" | "quote";

export const SUPPORT_MODE_INFO: Record<SupportMode, { button: string; title: string; description: string }> = {
  warranty: {
    button: "Reportar fallo (en garantía)",
    title: "Reportar un fallo en garantía",
    description: "Está en garantía: revisaremos y corregiremos el fallo sin coste.",
  },
  maintenance: {
    button: "Abrir incidencia",
    title: "Abrir una incidencia",
    description: "Tu mantenimiento la cubre. El tiempo que dediquemos se descuenta de las horas de tu plan.",
  },
  quote: {
    button: "Solicitar presupuesto de corrección",
    title: "Solicitar presupuesto de corrección",
    description:
      "Esta automatización ya no está en garantía ni tiene mantenimiento. Te enviaremos un presupuesto antes de hacer nada. El hosting no incluye correcciones.",
  },
};

/** Columna «Mantenimiento» de la tabla (3.2): Activo / No contratado / En garantía hasta … */
export function automationCoverageText(a: Pick<ServiceAutomation, "warranty_until" | "maintenance">): { text: string; tone: Tone } {
  if (a.warranty_until) return { text: `En garantía hasta el ${formatDay(a.warranty_until)}`, tone: "success" };
  if (a.maintenance === "active") return { text: "Activo", tone: "success" };
  return { text: "No contratado", tone: "sched" };
}

export type ServiceOverview = {
  generated_at: string | null;
  coverages: ServiceCoverage[];
  automations: ServiceAutomation[];
};

/* ------------------------------------------------------------------------ */
/* Carga                                                                    */
/* ------------------------------------------------------------------------ */

/**
 * Carga la vista del servicio una vez por montaje (y al llamar a `reload`).
 * Es independiente del resto de la página: si falla, solo esta sección
 * muestra el error y el botón de reintentar.
 */
export function useServiceOverview(enabled: boolean) {
  const [data, setData] = useState<ServiceOverview | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    const { data: result, error: rpcError } = await supabase.rpc("get_client_service_overview");
    if (request !== requestRef.current) return;
    if (rpcError) {
      setError("No hemos podido cargar el seguimiento de tu servicio. Inténtalo de nuevo en unos segundos.");
      setLoading(false);
      return;
    }
    const raw = (result ?? {}) as Partial<ServiceOverview>;
    setData({
      generated_at: raw.generated_at ?? null,
      coverages: Array.isArray(raw.coverages) ? raw.coverages : [],
      automations: Array.isArray(raw.automations) ? raw.automations : [],
    });
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload };
}

/* ------------------------------------------------------------------------ */
/* Formato                                                                  */
/* ------------------------------------------------------------------------ */

const TZ = "Europe/Madrid";

const dayFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const shortDayFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
const dateTimeFmt = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const relativeFmt = new Intl.RelativeTimeFormat("es-ES", { numeric: "auto" });

/** "2026-12-03" (fecha sin hora) o un timestamp → Date estable en Madrid. */
const toDate = (value?: string | null) => {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDay = (value?: string | null) => {
  const date = toDate(value);
  return date ? dayFmt.format(date) : "—";
};

export const formatShortDay = (value?: string | null) => {
  const date = toDate(value);
  return date ? shortDayFmt.format(date) : "—";
};

export const formatDateTime = (value?: string | null) => {
  const date = toDate(value);
  return date ? dateTimeFmt.format(date) : "—";
};

/** "hace 3 horas", "ayer", "hace 5 días". */
export const formatRelative = (value?: string | null) => {
  const date = toDate(value);
  if (!date) return null;
  const diffSeconds = (date.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return "hace un momento";
  if (abs < 3600) return relativeFmt.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86400) return relativeFmt.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 86400 * 30) return relativeFmt.format(Math.round(diffSeconds / 86400), "day");
  return `el ${shortDayFmt.format(date)}`;
};

/** 90 → "1 h 30 min"; 45 → "45 min"; 120 → "2 h"; 0 → "0 min". Sin signo. */
export const formatMinutes = (value?: number | null) => {
  const total = Math.round(Math.abs(Number(value ?? 0)));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  if (!minutes) return `${hours} h`;
  return `${hours} h ${minutes} min`;
};

export const hoursToMinutes = (hours?: number | null) => Math.round(Number(hours ?? 0) * 60);

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/* ------------------------------------------------------------------------ */
/* Etiquetas                                                                */
/* ------------------------------------------------------------------------ */

const INTERVENTION_LABELS: Record<string, string> = {
  preventive: "Preventivo",
  corrective: "Correctivo",
  evolutive: "Evolutivo",
  monitoring: "Monitorización",
  review: "Revisión",
  incident: "Incidencia",
  support: "Soporte",
  meeting: "Reunión",
  other: "Otro trabajo",
};

export const interventionLabel = (value?: string | null) =>
  (value && INTERVENTION_LABELS[value]) || "Trabajo";

export const activityLabel = (value?: string | null) =>
  (value && INTERVENTION_LABELS[value]) || "Trabajo";

const PERIOD_LABELS: Record<string, string> = {
  monthly: "al mes",
  quarterly: "por trimestre",
  semiannual: "por semestre",
  yearly: "al año",
  coverage_term: "para toda la vigencia",
};

export const periodLabel = (value?: string | null) => (value && PERIOD_LABELS[value]) || null;

export type Tone = "success" | "warning" | "danger" | "sched" | "brand";

export const LIFECYCLE: Record<CoverageLifecycle, { label: string; tone: Tone }> = {
  active: { label: "Activa", tone: "success" },
  expiring: { label: "Termina pronto", tone: "warning" },
  upcoming: { label: "Próximamente", tone: "sched" },
  paused: { label: "En pausa", tone: "warning" },
  expired: { label: "Finalizada", tone: "sched" },
  cancelled: { label: "Cancelada", tone: "sched" },
  completed: { label: "Completada", tone: "sched" },
};

export const lifecycleInfo = (value?: string | null) =>
  LIFECYCLE[(value ?? "") as CoverageLifecycle] ?? { label: "Sin estado", tone: "sched" as Tone };

export const isCurrentCoverage = (coverage: ServiceCoverage) =>
  ["active", "expiring", "paused", "upcoming"].includes(coverage.lifecycle);

/** Texto de cliente para la salud de una automatización (siempre con icono). */
export const HEALTH: Record<AutomationHealth, { label: string; tone: Tone }> = {
  healthy: { label: "Funcionando correctamente", tone: "success" },
  warning: { label: "Con avisos", tone: "warning" },
  failing: { label: "Con fallos · nuestro equipo lo está revisando", tone: "danger" },
  inactive: { label: "Desactivada", tone: "sched" },
  review: { label: "En revisión por nuestro equipo", tone: "warning" },
  unknown: { label: "Sin datos todavía", tone: "sched" },
};

export const healthInfo = (value?: string | null) =>
  HEALTH[(value ?? "unknown") as AutomationHealth] ?? HEALTH.unknown;

/** Una automatización "necesita atención" si tiene avisos, fallos o está en revisión. */
export const needsAttention = (automation: ServiceAutomation) =>
  automation.health === "failing" ||
  automation.health === "warning" ||
  automation.health === "review" ||
  Boolean(automation.open_incident);

/* ------------------------------------------------------------------------ */
/* Renovación / fin del servicio (compartido con la página y el Resumen)    */
/* ------------------------------------------------------------------------ */

const isoDayFmt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

/** Fecha (YYYY-MM-DD) en Madrid de una fecha o timestamp; hoy si no se pasa. */
export const madridDay = (value?: string | Date | null) => {
  if (value === undefined) return isoDayFmt.format(new Date());
  if (value === null) return null;
  const date = value instanceof Date ? value : toDate(value);
  return date ? isoDayFmt.format(date) : null;
};

/**
 * Último día con servicio de Modira Care para una fecha de fin de Stripe (límite
 * exclusivo): el día anterior, el mismo criterio que service_coverages.ends_on (225)
 * y que maintenance-stripe (logic.ts, lastServiceDay).
 */
export function careLastServiceDay(effectiveAt?: string | null): string | null {
  if (!effectiveAt) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(effectiveAt);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Texto único de la baja de Modira Care (condiciones 3.2: sin preaviso, efecto al final
 * del periodo pagado). El CRM dice lo mismo en la ficha del contrato.
 */
export function careCancellationText(lastDay: string | null, format: (day: string) => string): string {
  return lastDay
    ? `Tu plan sigue activo hasta el ${format(lastDay)}. No se te cobrará más.`
    : "Tu plan sigue activo hasta el final del periodo ya pagado. No se te cobrará más.";
}

export type RenewalInfo =
  | { kind: "cancelling"; label: "Fin del servicio"; date: string; note: "Cancelación programada" }
  | { kind: "renews"; label: "Próxima renovación"; date: string; note: null }
  | { kind: "pending"; label: "Próxima renovación"; date: string; note: "Renovación pendiente de confirmar" }
  | { kind: "none"; label: "Próxima renovación"; date: null; note: null };

/**
 * Qué decir sobre el final o la renovación de un contrato de mantenimiento.
 * - Cancelación programada → "Fin del servicio" (último día: `lastDay` de la
 *   cobertura si existe; si no, el día anterior a cancel_effective_at o, si falta,
 *   a current_period_end, porque Stripe da un límite exclusivo).
 * - current_period_end ya pasado (Stripe aún no lo ha actualizado) → no es una
 *   renovación próxima: "Renovación pendiente de confirmar" con el último
 *   periodo registrado, en tono neutro.
 */
export function contractRenewalInfo(
  contract: {
    estado?: string | null;
    current_period_end?: string | null;
    cancel_at_period_end?: boolean | null;
    cancel_effective_at?: string | null;
  } | null | undefined,
  lastDay?: string | null,
): RenewalInfo {
  if (!contract) return { kind: "none", label: "Próxima renovación", date: null, note: null };
  if (contract.cancel_at_period_end) {
    const date = lastDay || careLastServiceDay(contract.cancel_effective_at || contract.current_period_end);
    if (date) return { kind: "cancelling", label: "Fin del servicio", date, note: "Cancelación programada" };
  }
  const end = contract.current_period_end;
  if (!end) return { kind: "none", label: "Próxima renovación", date: null, note: null };
  const endDay = madridDay(end);
  if (endDay && endDay < madridDay()!) {
    return { kind: "pending", label: "Próxima renovación", date: end, note: "Renovación pendiente de confirmar" };
  }
  return { kind: "renews", label: "Próxima renovación", date: end, note: null };
}
