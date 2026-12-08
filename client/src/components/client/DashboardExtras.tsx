import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ScrollableList } from "@/components/modira/ScrollableList";
import { useLocation } from "wouter";
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Building2,
  ClipboardList,
  FileText,
  Flag,
  Globe,
  History,
  Phone,
  ScrollText,
  ShieldCheck,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ModiraSymbol } from "@/components/modira/ModiraLogo";
import { StatusPill } from "@/components/modira/PageKit";
import {
  contractRenewalInfo,
  formatMinutes,
  isCurrentCoverage,
  needsAttention,
  type ServiceOverview,
} from "@/components/maintenance/serviceOverview";
import { cn } from "@/lib/utils";

/**
 * ============================================================
 * RESUMEN · BLOQUES AÑADIDOS EN LA REMODELACIÓN (2026-12)
 * ============================================================
 * Datos que el cliente ya podía leer (RLS) y que el portal no mostraba:
 * - maintenance_contracts: plan, cuota, renovación e incidencias de cobro.
 * - activity_log: actividad reciente de su empresa (lista blanca de acciones,
 *   textos propios; nunca la descripción libre escrita por el equipo).
 * - legal_acceptances: qué documentos legales aceptó y cuándo.
 * - companies: teléfono, web, sector, plantilla, idioma y moneda.
 * Cada bloque pide columnas explícitas y falla en silencio (no bloquea el
 * Resumen si un dato no está disponible).
 */

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const formatDate = (value?: string | null) => (value ? dateFmt.format(new Date(value)) : "—");
const money = (value: number, currency = "EUR") =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);

async function getCompanyId(userId: string) {
  const { data } = await supabase.from("profiles").select("company_id").eq("id", userId).maybeSingle();
  return (data as { company_id?: string | null } | null)?.company_id ?? null;
}

/* ------------------------------------------------------------------------ */
/* Tarjeta de contrato (metal)                                               */
/* ------------------------------------------------------------------------ */

type CareContract = {
  id: string;
  nombre_plan: string | null;
  estado: string | null;
  precio: number | string | null;
  agreed_monthly_price: number | string | null;
  moneda: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  cancel_effective_at: string | null;
  billing_blocked_at: string | null;
  billing_failure_count: number | null;
};

/** Nombres legibles de los códigos de idioma y moneda de la empresa. */
const LANGUAGE_NAMES: Record<string, string> = { es: "Español", en: "Inglés", ca: "Catalán", fr: "Francés", pt: "Portugués", de: "Alemán", it: "Italiano" };
const CURRENCY_NAMES: Record<string, string> = { EUR: "Euro (€)", USD: "Dólar estadounidense ($)", GBP: "Libra esterlina (£)" };
function languageLabel(code?: string | null) { if (!code) return "—"; return LANGUAGE_NAMES[code.toLowerCase()] ?? code.toUpperCase(); }
function currencyLabel(code?: string | null) { if (!code) return "—"; return CURRENCY_NAMES[code.toUpperCase()] ?? code.toUpperCase(); }

/**
 * Tarjeta Modira Care: aluminio cepillado, se inclina hacia el cursor
 * (solo puntero fino y sin "reducir movimiento"). No cambia con el primario.
 */

export function CareCard({ className }: { className?: string }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [contracts, setContracts] = useState<CareContract[] | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const [service, setService] = useState<ServiceOverview | null>(null);

  // Seguimiento del servicio: una sola petición al montar; si falla, no se muestra.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.rpc("get_client_service_overview");
      if (cancelled || error || !data) return;
      const raw = data as Partial<ServiceOverview>;
      setService({
        generated_at: raw.generated_at ?? null,
        coverages: Array.isArray(raw.coverages) ? raw.coverages : [],
        automations: Array.isArray(raw.automations) ? raw.automations : [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("maintenance_contracts")
        .select(
          "id, nombre_plan, estado, precio, agreed_monthly_price, moneda, current_period_end, cancel_at_period_end, cancel_effective_at, billing_blocked_at, billing_failure_count",
        )
        .in("estado", ["activo", "pausado"])
        .eq("contract_kind", "maintenance") // 242: el hosting tiene su propio bloque
        .order("created_at", { ascending: false });
      if (!cancelled) setContracts(error ? [] : ((data as CareContract[]) ?? []));
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const canTilt = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const onMove = (event: PointerEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (!el || !canTilt()) return;
    const r = el.getBoundingClientRect();
    const nx = (event.clientX - r.left) / r.width - 0.5;
    const ny = (event.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1000px) rotateX(${(-ny * 6).toFixed(2)}deg) rotateY(${(nx * 8).toFixed(2)}deg) translateY(-2px)`;
    el.style.setProperty("--mx", `${((nx + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${((ny + 0.5) * 100).toFixed(1)}%`);
  };
  const onLeave = () => {
    if (cardRef.current) cardRef.current.style.transform = "";
  };

  if (contracts === null) {
    return <div className={cn("m-skeleton min-h-[208px] rounded-[20px]", className)} aria-hidden="true" />;
  }

  const contract = contracts[0];
  const paused = contract && (contract.estado || "").toLowerCase() === "pausado";
  const billingIssue = contracts.find(
    (item) => item.billing_blocked_at || Number(item.billing_failure_count ?? 0) > 0,
  );
  const fee = contract ? Number(contract.agreed_monthly_price ?? contract.precio ?? 0) : 0;
  const renewal = contractRenewalInfo(contract);

  // Horas restantes del mantenimiento vigente con bolsa de horas, y salud de automatizaciones.
  const hoursCoverage = service?.coverages.find(
    (c) =>
      c.coverage_type === "maintenance" &&
      isCurrentCoverage(c) &&
      c.current_period?.remaining_minutes != null,
  );
  const remaining = hoursCoverage?.current_period?.remaining_minutes ?? null;
  const automations = service?.automations ?? [];
  const attention = automations.filter(needsAttention).length;
  const showAutomations = attention > 0 || automations.some((a) => a.health === "healthy");

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <button
        ref={cardRef}
        type="button"
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onClick={() => setLocation(contract ? "/area-cliente/mantenimiento" : "/area-cliente/mantenimiento/planes")}
        aria-label={
          contract
            ? `Plan ${contract.nombre_plan ?? "de mantenimiento"}, ${paused ? "pausado" : "activo"}. Ver mantenimiento`
            : "Sin plan de mantenimiento. Ver planes disponibles"
        }
        className="m-metal flex min-h-[208px] w-full flex-col justify-between rounded-[20px] p-5 text-left sm:p-6"
      >
        <span className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2" style={{ color: "var(--m-metal-fg)" }}>
            <ModiraSymbol size={18} />
            <span className="modira-wordmark text-[11px]">MODIRA</span>
          </span>
          <span className="m-mono" style={{ color: "var(--m-metal-fg2)" }}>Care</span>
        </span>

        <span className="block">
          <span className="m-disp block text-[28px] sm:text-[30px]" style={{ color: "var(--m-metal-fg)" }}>
            {contract ? contract.nombre_plan || "Mantenimiento" : "Sin plan"}
          </span>
          {contracts.length > 1 ? (
            <span className="m-mono mt-1 block" style={{ color: "var(--m-metal-fg2)" }}>
              +{contracts.length - 1} {contracts.length - 1 === 1 ? "contrato más" : "contratos más"}
            </span>
          ) : null}
        </span>

        <span className="flex flex-wrap items-end justify-between gap-3">
          <span className="flex flex-col gap-1">
            <span className="m-mono text-[10px]" style={{ color: "var(--m-metal-fg2)" }}>
              {contract ? "Cuota" : "Mantenimiento"}
            </span>
            <span className="m-mono" style={{ color: "var(--m-metal-fg)" }}>
              {contract ? `${money(fee, contract.moneda || "EUR")}/mes` : "Ver planes"}
            </span>
          </span>
          {contract ? (
            <span className="flex flex-col items-end gap-1">
              <span className="m-mono text-[10px]" style={{ color: "var(--m-metal-fg2)" }}>
                {renewal.kind === "cancelling" ? "Finaliza" : "Renueva"}
              </span>
              <span className="m-mono" style={{ color: "var(--m-metal-fg)" }}>
                {renewal.kind === "pending" ? "Pendiente de confirmar" : formatDate(renewal.date)}
              </span>
            </span>
          ) : null}
        </span>
      </button>

      {contract ? (
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={paused ? "warning" : "success"}>{paused ? "Pausado" : "Funcionando"}</StatusPill>
          {contract.cancel_at_period_end ? <StatusPill tone="sched">Cancelación programada</StatusPill> : null}
        </div>
      ) : null}

      {remaining != null || showAutomations ? (
        <button
          type="button"
          onClick={() => setLocation("/area-cliente/mantenimiento")}
          className="flex min-h-11 flex-col gap-1 rounded-2xl border border-line-subtle bg-surface px-4 py-3 text-left text-[13px] hover:bg-surface-2"
        >
          {remaining != null ? (
            <span className="text-ink-2">
              {remaining < 0
                ? `Has superado las horas incluidas en ${formatMinutes(-remaining)}`
                : `Te quedan ${formatMinutes(remaining)} de mantenimiento este periodo`}
            </span>
          ) : null}
          {showAutomations ? (
            <span className={cn("inline-flex items-center gap-1.5 font-semibold", attention ? "text-warning" : "text-success")}>
              {attention ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              )}
              {attention
                ? `${attention} ${attention === 1 ? "automatización necesita" : "automatizaciones necesitan"} atención`
                : "Automatizaciones funcionando correctamente"}
            </span>
          ) : null}
        </button>
      ) : null}

      {billingIssue ? (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-danger-line bg-danger-bg p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={1.9} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-danger">
              {billingIssue.billing_blocked_at ? "Cobro bloqueado" : "No se pudo cobrar la cuota"}
            </p>
            <p className="mt-1 text-[13px] leading-snug text-ink-2">
              Revisa tu método de pago en Mantenimiento para que el servicio siga activo.
            </p>
            <button
              type="button"
              onClick={() => setLocation("/area-cliente/mantenimiento")}
              className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-danger underline-offset-4 hover:underline"
            >
              Revisar el pago
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Actividad reciente                                                        */
/* ------------------------------------------------------------------------ */

type ActivityRow = {
  id: string;
  action: string;
  resource_type: string | null;
  created_at: string;
};

const ACTIVITY_LABELS: Record<string, { label: string; href: string; icon: typeof History }> = {
  "project.created": { label: "Se creó un proyecto", href: "/area-cliente/proyectos", icon: BriefcaseBusiness },
  "project.updated": { label: "Se actualizó un proyecto", href: "/area-cliente/proyectos", icon: BriefcaseBusiness },
  "project_update.created": { label: "Nueva novedad en un proyecto", href: "/area-cliente/proyectos", icon: BriefcaseBusiness },
  "project_milestone.created": { label: "Nuevo hito en un proyecto", href: "/area-cliente/proyectos", icon: Flag },
  "project_document.attached": { label: "Nuevo documento de proyecto", href: "/area-cliente/documentos", icon: FileText },
  "project.change_requests_configured": { label: "Se habilitaron las solicitudes de cambio", href: "/area-cliente/proyectos", icon: ClipboardList },
  "project.change_request_created": { label: "Enviaste una solicitud de cambio", href: "/area-cliente/proyectos", icon: ClipboardList },
  "project.change_request_in_review": { label: "Tu solicitud de cambio está en revisión", href: "/area-cliente/proyectos", icon: ClipboardList },
  "project.change_request_accepted": { label: "Se aceptó tu solicitud de cambio", href: "/area-cliente/proyectos", icon: ClipboardList },
  "project.change_request_completed": { label: "Se completó tu solicitud de cambio", href: "/area-cliente/proyectos", icon: ClipboardList },
  "project_scope_version.published": { label: "Nuevo alcance de proyecto publicado", href: "/area-cliente/proyectos", icon: ScrollText },
  "project_scope_change_request.created": { label: "Pediste cambios en el alcance", href: "/area-cliente/proyectos", icon: ScrollText },
  company_change_approved: { label: "Se aprobó un cambio de empresa", href: "/area-cliente#perfil", icon: Building2 },
  company_fiscal_change_requested: { label: "Solicitaste un cambio fiscal", href: "/area-cliente#perfil", icon: Building2 },
  company_fiscal_change_approved: { label: "Se aprobó tu cambio fiscal", href: "/area-cliente#perfil", icon: Building2 },
  company_fiscal_change_rejected: { label: "Se rechazó tu cambio fiscal", href: "/area-cliente#perfil", icon: Building2 },
};

export function RecentActivity({ className }: { className?: string }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [rows, setRows] = useState<ActivityRow[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("activity_log")
        .select("id, action, resource_type, created_at")
        .in("action", Object.keys(ACTIVITY_LABELS))
        .order("created_at", { ascending: false })
        .limit(30);
      if (!cancelled) setRows(error ? [] : ((data as ActivityRow[]) ?? []));
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <section aria-labelledby="actividad-titulo" className={cn("rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="m-mono text-ink-muted">Historial</p>
          <h2 id="actividad-titulo" className="m-h2 mt-1 text-ink">Actividad reciente</h2>
        </div>
        <History className="h-5 w-5 text-ink-faint" strokeWidth={1.75} aria-hidden="true" />
      </div>

      {rows === null ? (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="m-skeleton h-11" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-ink-muted">
          Aún no hay actividad registrada. Aquí verás los cambios en tus proyectos, documentos y datos de empresa.
        </p>
      ) : (
        <ScrollableList as="ol" total={rows.length} label="Actividad reciente" className="m-reveal" listClassName="relative space-y-1">
          {rows.map((row) => {
            const meta = ACTIVITY_LABELS[row.action];
            const Icon = meta.icon;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => setLocation(meta.href)}
                  className="group flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2"
                >
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-muted group-hover:bg-surface-3">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{meta.label}</span>
                    <time dateTime={row.created_at} className="block text-xs text-ink-muted">
                      {dateTimeFmt.format(new Date(row.created_at))}
                    </time>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ScrollableList>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------------ */
/* Registro legal                                                            */
/* ------------------------------------------------------------------------ */

type AcceptanceRow = {
  id: string;
  document_id: string | null;
  action_type: string | null;
  context: string | null;
  accepted_at: string | null;
  created_at: string;
};

const DOCUMENT_LABELS: Record<string, string> = {
  terms_of_use: "Condiciones de uso",
  privacy_information: "Información de privacidad",
  maintenance_contract_terms: "Condiciones del contrato de mantenimiento",
  maintenance_specific_conditions: "Condiciones específicas de mantenimiento",
  audit_terms: "Condiciones del diagnóstico",
  contract_terms: "Condiciones de contratación de proyectos",
  data_processing_agreement: "Acuerdo de encargo del tratamiento",
};
const CONTEXT_LABELS: Record<string, string> = {
  registration: "Alta de la cuenta",
  maintenance_checkout: "Contratación de mantenimiento",
  audit_request: "Solicitud de diagnóstico",
  quotation_acceptance: "Aceptación de presupuesto",
  maintenance_checkout_dpa: "Contratación de mantenimiento",
};

export function LegalRecord({ className }: { className?: string }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Array<AcceptanceRow & { title: string }> | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("legal_acceptances")
        .select("id, document_id, action_type, context, accepted_at, created_at")
        .eq("user_id", user.id)
        .order("accepted_at", { ascending: false })
        .limit(50);
      if (error || !data) {
        if (!cancelled) setRows([]);
        return;
      }
      const acceptances = data as AcceptanceRow[];
      // Cada usuario puede leer las versiones vigentes y las que aceptó (migración 227).
      const ids = Array.from(new Set(acceptances.map((row) => row.document_id).filter(Boolean))) as string[];
      const docs = new Map<string, { document_type: string; version: string | null; title: string | null }>();
      if (ids.length) {
        const { data: docRows } = await supabase
          .from("legal_documents")
          .select("id, document_type, version, title")
          .in("id", ids);
        (docRows as Array<{ id: string; document_type: string; version: string | null; title: string | null }> | null)?.forEach(
          (doc) => docs.set(doc.id, doc),
        );
      }
      if (cancelled) return;
      setRows(
        acceptances.map((row) => {
          const doc = row.document_id ? docs.get(row.document_id) : undefined;
          const base = doc
            ? DOCUMENT_LABELS[doc.document_type] ?? doc.title ?? "Documento legal"
            : `Documento legal · ${CONTEXT_LABELS[row.context ?? ""] ?? "versión anterior"}`;
          return { ...row, title: doc?.version ? `${base} · v${doc.version}` : base };
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <section aria-labelledby="legal-titulo" className={cn("rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="m-mono text-ink-muted">Privacidad</p>
          <h2 id="legal-titulo" className="m-h2 mt-1 text-ink">Documentos aceptados</h2>
        </div>
        <ShieldCheck className="h-5 w-5 text-ink-faint" strokeWidth={1.75} aria-hidden="true" />
      </div>
      {rows === null ? (
        <div className="m-skeleton h-24" aria-hidden="true" />
      ) : rows.length === 0 ? (
        <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-ink-muted">No hay aceptaciones registradas en tu cuenta.</p>
      ) : (
        <ScrollableList as="ul" total={rows.length} label="Documentos aceptados" listClassName="divide-y divide-line-subtle">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="min-w-0 text-sm text-ink [overflow-wrap:anywhere]">
                {row.title}
                {row.document_id && row.context && CONTEXT_LABELS[row.context] ? (
                  <span className="mt-0.5 block text-xs text-ink-muted">{CONTEXT_LABELS[row.context]}</span>
                ) : null}
              </span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">
                <StatusPill tone="success">{row.action_type === "acknowledged" ? "Leído" : "Aceptado"}</StatusPill>
                <time dateTime={row.accepted_at ?? row.created_at}>{formatDate(row.accepted_at ?? row.created_at)}</time>
              </span>
            </li>
          ))}
        </ScrollableList>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------------ */
/* Ficha de empresa: datos de contacto que no se mostraban                   */
/* ------------------------------------------------------------------------ */

type CompanyExtra = {
  phone: string | null;
  website: string | null;
  industry: string | null;
  employees: number | null;
  language: string | null;
  currency: string | null;
};

export function CompanyExtraFields({ className }: { className?: string }) {
  const { user } = useAuth();
  const [company, setCompany] = useState<CompanyExtra | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const companyId = await getCompanyId(user.id);
      if (!companyId) return;
      const { data } = await supabase
        .from("companies")
        .select("phone, website, industry, employees, language, currency")
        .eq("id", companyId)
        .maybeSingle();
      if (!cancelled && data) setCompany(data as CompanyExtra);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!company) return null;
  const site = company.website?.trim();
  const siteHref = site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : null;
  const fields: Array<{ label: string; value: React.ReactNode; icon?: typeof Phone }> = [
    { label: "Teléfono", value: company.phone || "—", icon: Phone },
    {
      label: "Web",
      value: siteHref ? (
        <a href={siteHref} target="_blank" rel="noopener noreferrer" className="text-brand-ink underline-offset-4 hover:underline">
          {site}
        </a>
      ) : (
        "—"
      ),
      icon: Globe,
    },
    { label: "Sector", value: company.industry || "—" },
    { label: "Plantilla", value: company.employees ? `${company.employees} personas` : "—" },
    { label: "Idioma", value: languageLabel(company.language) },
    { label: "Moneda", value: currencyLabel(company.currency) },
  ];

  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {fields.map((field) => (
        <div key={field.label} className="min-w-0">
          <dt className="m-mono text-ink-muted">{field.label}</dt>
          <dd className="mt-1 text-sm text-ink [overflow-wrap:anywhere]">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}
