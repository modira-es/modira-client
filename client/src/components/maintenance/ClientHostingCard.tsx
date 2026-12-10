import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, CreditCard, Loader2, LogOut, Server } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/components/modira/PageKit";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Hosting del cliente (migración 242): una cuota por empresa, avisos de cobro,
// método de pago y solicitudes de baja del servicio. Todo lo decide el servidor
// (get_client_hosting, request_service_cancellation, hosting-stripe).

type HostingStatus = "none" | "pending_setup" | "active" | "cancel_scheduled" | "included_in_maintenance";

interface ClientHosting {
  status: HostingStatus;
  required_tier: string;
  required_tier_label: string | null;
  monthly_price: number | null;
  contract: {
    plan: string;
    price: number;
    estado: string;
    started_on: string | null;
    next_renewal: string | null;
    cancel_at_period_end: boolean;
    cancel_effective_at: string | null;
    pending_plan: string | null;
    pending_change_effective_at: string | null;
  } | null;
  projects: Array<{
    project_id: string;
    nombre: string;
    tier: string | null;
    tier_label: string | null;
    covered_by_maintenance: boolean;
    maintenance_plan: string | null;
    billable: boolean;
  }>;
  scheduled_changes: Array<{
    project_id: string;
    project: string;
    from_tier_label: string | null;
    to_tier_label: string | null;
    effective_from: string | null;
    monthly_difference: number | null;
  }>;
  payment_method: { saved: boolean; brand: string | null; last4: string | null };
  warnings: Array<{ code: string; message: string; action: string | null }>;
  cancellation_requests: Array<{
    id: string;
    project_id: string;
    project: string;
    status: "pending" | "withdrawn" | "approved" | "rejected";
    reason: string;
    resolution: string | null;
    effective_on: string | null;
    created_at: string;
  }>;
}

const STATUS: Record<HostingStatus, { label: string; tone: "success" | "warning" | "danger" | "sched" | "brand" }> = {
  none: { label: "Sin cuota de hosting", tone: "sched" },
  pending_setup: { label: "Pendiente de configurar", tone: "warning" },
  active: { label: "Activo", tone: "success" },
  cancel_scheduled: { label: "Baja al final del periodo", tone: "warning" },
  included_in_maintenance: { label: "Incluido en tu mantenimiento", tone: "success" },
};

const CANCELLATION_STATUS: Record<string, string> = {
  pending: "Pendiente de respuesta",
  withdrawn: "Retirada",
  approved: "Aprobada",
  rejected: "Rechazada",
};

const euro = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(Number(value));

const day = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }).format(
        new Date(value.length === 10 ? `${value}T12:00:00Z` : value),
      )
    : "—";

const messageOf = (error: unknown) =>
  error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "No hemos podido completar la acción.";

const fieldClass =
  "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
const secondaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-surface-2";
const primaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-on-brand hover:bg-brand-hover";

async function invokeHosting(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("hosting-stripe", { body });
  if (error) throw error;
  if (data?.error) throw new Error(String(data.error));
  return data as Record<string, unknown>;
}

/** Marca de la tarjeta como la escribe el emisor (Stripe la devuelve en minúsculas). */
const CARD_BRANDS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay", cartes_bancaires: "Cartes Bancaires" };
function cardBrandLabel(brand: string | null): string {
  if (!brand) return "Tarjeta";
  return CARD_BRANDS[brand.toLowerCase()] ?? brand.charAt(0).toUpperCase() + brand.slice(1);
}

export default function ClientHostingCard() {
  const [data, setData] = useState<ClientHosting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingMethod, setSavingMethod] = useState(false);
  const [cancelProject, setCancelProject] = useState<{ id: string; nombre: string } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const confirmedRef = useRef(false);
  const reasonId = useId();
  const headingId = useId();

  const load = useCallback(async () => {
    const { data: result, error: rpcError } = await supabase.rpc("get_client_hosting");
    if (rpcError) {
      setError(messageOf(rpcError));
      return;
    }
    setError(null);
    setData((result ?? null) as ClientHosting | null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Vuelta de Stripe Checkout (modo setup): ?hosting_setup=<id de sesión> o =cancelled.
  useEffect(() => {
    if (confirmedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("hosting_setup");
    if (!sessionId) return;
    confirmedRef.current = true;
    params.delete("hosting_setup");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    if (sessionId === "cancelled") {
      toast.info("No se ha guardado ningún método de pago.");
      return;
    }
    void (async () => {
      try {
        const result = await invokeHosting({ action: "confirm_setup_session", session_id: sessionId });
        if (result.saved) toast.success("Método de pago guardado. Las próximas cuotas de hosting se cobrarán con él.");
        else toast.info(String(result.message ?? "El método de pago todavía no está confirmado."));
      } catch (err) {
        toast.error(`No hemos podido guardar el método de pago: ${messageOf(err)}`);
      } finally {
        await load();
      }
    })();
  }, [load]);

  const savePaymentMethod = async () => {
    setSavingMethod(true);
    try {
      const result = await invokeHosting({ action: "create_setup_session" });
      if (typeof result.url === "string") {
        window.location.assign(result.url);
        return;
      }
      throw new Error("Stripe no ha devuelto la página de pago.");
    } catch (err) {
      toast.error(messageOf(err));
      setSavingMethod(false);
    }
  };

  const requestCancellation = async () => {
    if (!cancelProject) return;
    setBusy(true);
    setDialogError(null);
    const { error: rpcError } = await supabase.rpc("request_service_cancellation", {
      p_project_id: cancelProject.id,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (rpcError) {
      setDialogError(messageOf(rpcError));
      return;
    }
    toast.success("Solicitud de baja enviada. Dirección te responderá; el servicio sigue activo mientras tanto.");
    setCancelProject(null);
    setReason("");
    await load();
  };

  const withdraw = async (id: string) => {
    setWithdrawing(id);
    const { error: rpcError } = await supabase.rpc("withdraw_service_cancellation", { p_request_id: id });
    setWithdrawing(null);
    if (rpcError) toast.error(messageOf(rpcError));
    else toast.success("Solicitud de baja retirada.");
    await load();
  };

  if (error) {
    return (
      <section className="mb-10 rounded-2xl border border-line-subtle bg-surface p-5" aria-labelledby={headingId}>
        <h2 id={headingId} className="m-h2 text-ink">
          Hosting
        </h2>
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      </section>
    );
  }
  if (!data) return null;
  const hasContent = data.status !== "none" || data.projects.length > 0 || data.cancellation_requests.length > 0;
  if (!hasContent) return null;

  // Con un cobro fallido el servicio sigue activo, pero la etiqueta no puede decir «Activo» en verde
  // junto al aviso rojo: dice que hay un cobro pendiente.
  // Si el mantenimiento cubre el hosting, la cuota exigible es «Sin hosting», pero la modalidad
  // real del proyecto es otra (p. ej. Hosting Básico): se muestra esa, con «incluida».
  const coveredTier = data.projects.find((p) => p.covered_by_maintenance && p.tier_label)?.tier_label;
  const modalityLabel =
    data.contract?.plan ??
    (data.status === "included_in_maintenance" && coveredTier
      ? `${coveredTier} (incluido en tu mantenimiento)`
      : data.required_tier === "none"
        ? "Sin hosting · 0 €"
        : data.required_tier_label) ??
    "—";
  const paymentFailed = data.warnings.some((w) => w.code === "payment_failed");
  const status = paymentFailed && data.status === "active" ? { label: "Cobro pendiente", tone: "danger" as const } : STATUS[data.status];
  const pendingByProject = new Map(data.cancellation_requests.filter((r) => r.status === "pending").map((r) => [r.project_id, r]));
  const showPaymentAction = data.warnings.some((w) => w.action === "save_payment_method" || w.action === "update_payment_method") || (data.contract && !data.payment_method.saved);

  return (
    <section className="mb-10" aria-labelledby={headingId}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 m-mono text-ink-muted">Servicio de hosting</p>
          <h2 id={headingId} className="m-h2 text-ink sm:text-[22px]">
            Hosting de tus automatizaciones
          </h2>
        </div>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-line-subtle bg-surface p-5">
        {data.warnings.map((warning) => (
          <div
            key={warning.code}
            role={warning.code === "payment_failed" ? "alert" : undefined}
            className={cn(
              "flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] leading-5",
              warning.code === "payment_failed" ? "bg-danger-bg text-danger" : "bg-warning-bg text-warning",
            )}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <div className="min-w-0">
              <p className="break-words">{warning.message}</p>
              {warning.code === "payment_failed" ? (
                <a href="/area-cliente/documentos" className="mt-1 inline-flex min-h-6 items-center font-semibold underline underline-offset-2">
                  Ver facturas de hosting en Documentos
                </a>
              ) : null}
            </div>
          </div>
        ))}

        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs text-ink-muted">Modalidad</dt>
            <dd className="text-sm font-semibold text-ink">{modalityLabel}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-muted">Cuota mensual (IVA incluido)</dt>
            <dd className="text-sm font-semibold tabular-nums text-ink">
              {data.contract
                ? euro(data.contract.price)
                : data.status === "pending_setup"
                  ? euro(data.monthly_price)
                  : data.status === "included_in_maintenance"
                    ? "Incluida en tu mantenimiento"
                    : data.status === "none"
                      ? "0 €"
                      : "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-ink-muted">{data.contract?.cancel_at_period_end ? "Fecha de baja" : "Próxima renovación"}</dt>
            <dd className="text-sm font-semibold text-ink">
              {data.contract?.cancel_at_period_end ? day(data.contract.cancel_effective_at ?? data.contract.next_renewal) : day(data.contract?.next_renewal)}
            </dd>
          </div>
        </dl>
        <p className="text-xs leading-5 text-ink-muted">
          Pagas una sola cuota por empresa, la de la modalidad más alta de tus proyectos en servicio. Los proyectos que cubre tu plan de mantenimiento no
          la suman. Un impago nunca detiene tus automatizaciones.
        </p>

        {data.contract?.pending_plan && (
          <p className="text-sm text-ink">
            A partir del {day(data.contract.pending_change_effective_at)} pasarás a <span className="font-semibold">{data.contract.pending_plan}</span>. Las
            facturas ya emitidas no cambian.
          </p>
        )}

        {data.scheduled_changes.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm text-ink">
            {data.scheduled_changes.map((change, index) => (
              <li key={`${change.project_id}-${index}`}>
                {change.project}: {change.from_tier_label ?? "—"} → {change.to_tier_label ?? "—"}
                {change.effective_from ? `, desde el ${day(change.effective_from)}` : ""}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
          <p className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
            <CreditCard className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
            {data.payment_method.saved
              ? `Método de pago guardado: ${cardBrandLabel(data.payment_method.brand)} terminada en ${data.payment_method.last4 ?? "—"}`
              : "Sin método de pago guardado: recibirás cada factura con 15 días para pagarla."}
          </p>
          {showPaymentAction && (
            <button type="button" className={primaryButton} onClick={() => void savePaymentMethod()} aria-busy={savingMethod}>
              {savingMethod ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CreditCard className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
              {data.payment_method.saved ? "Cambiar método de pago" : "Guardar método de pago"}
            </button>
          )}
        </div>

        {data.projects.length > 0 && (
          <div className="border-t border-line-subtle pt-4">
            <h3 className="m-label text-ink-muted">Proyectos en servicio</h3>
            <ul className="mt-2 divide-y divide-line-subtle">
              {data.projects.map((project) => {
                const pending = pendingByProject.get(project.project_id);
                return (
                  <li key={project.project_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-ink">{project.nombre}</p>
                      <p className="text-xs text-ink-muted">
                        {project.tier === "none" ? "Sin hosting · 0 €" : project.tier_label ?? "Modalidad sin definir"}
                        {project.covered_by_maintenance
                          ? ` · incluido en tu mantenimiento${project.maintenance_plan ? ` (${project.maintenance_plan})` : ""}`
                          : project.billable
                            ? " · en tu cuota de hosting"
                            : ""}
                      </p>
                    </div>
                    {pending ? (
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => void withdraw(pending.id)}
                        aria-busy={withdrawing === pending.id}
                      >
                        {withdrawing === pending.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                        Retirar la solicitud de baja
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => setCancelProject({ id: project.project_id, nombre: project.nombre })}
                      >
                        <LogOut className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                        Solicitar baja del servicio
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {data.cancellation_requests.length > 0 && (
          <div className="border-t border-line-subtle pt-4">
            <h3 className="m-label text-ink-muted">Solicitudes de baja</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {data.cancellation_requests.map((request) => (
                <li key={request.id} className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] leading-5 text-ink-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{request.project}</span>
                    <StatusPill tone={request.status === "approved" ? "success" : request.status === "rejected" ? "danger" : request.status === "pending" ? "warning" : "sched"}>
                      {CANCELLATION_STATUS[request.status] ?? request.status}
                    </StatusPill>
                  </p>
                  {request.resolution && <p className="mt-1 break-words">Respuesta: {request.resolution}</p>}
                  {request.status === "approved" && request.effective_on && <p className="mt-1">La baja se aplica el {day(request.effective_on)}.</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Dialog
        open={!!cancelProject}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setCancelProject(null);
            setReason("");
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Solicitar baja del servicio</DialogTitle>
            <DialogDescription>
              {cancelProject?.nombre}. Dirección revisará tu solicitud y te responderá. Si se aprueba, el hosting de este proyecto termina al final del
              periodo ya pagado; no se cobra nada más por él.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="text-[13px] font-medium text-ink">
              Motivo
            </label>
            <textarea
              id={reasonId}
              className={cn(fieldClass, "min-h-[110px]")}
              value={reason}
              maxLength={2000}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-xs text-ink-muted">Mínimo 10 caracteres.</p>
          </div>
          {dialogError && (
            <p role="alert" className="text-[13px] text-danger">
              {dialogError}
            </p>
          )}
          <DialogFooter>
            <button type="button" className={secondaryButton} onClick={() => setCancelProject(null)} disabled={busy}>
              Volver
            </button>
            <button
              type="button"
              className={cn(
                "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-danger-fill px-4 text-[13px] font-semibold text-white hover:bg-danger-fill-hover disabled:opacity-50",
                busy && "pointer-events-none",
              )}
              onClick={() => void requestCancellation()}
              disabled={reason.trim().length < 10 && !busy}
              aria-busy={busy}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Server className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
              Enviar solicitud de baja
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
