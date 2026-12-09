import { useCallback, useEffect, useId, useState } from "react";
import { CheckCircle2, Clock3, Loader2, MessageSquarePlus, PackageCheck, PauseCircle, Undo2, Wrench } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/components/modira/PageKit";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** get_client_pending_deliveries() (240; pause_count y pause_limit desde la 250) */
export type PendingDelivery = {
  project_id: string;
  project_name: string;
  acceptance_id: string;
  delivery_number: number;
  delivered_at: string;
  delivery_note: string | null;
  review_scope: "full" | "correction";
  review_subject: string | null;
  status: "pending" | "paused";
  paused: boolean;
  /** Pausas del plazo que ya ha usado esta entrega (250). */
  pause_count?: number;
  /** Pausas que admite cada entrega (250). */
  pause_limit?: number;
  deadline_on: string;
  deadline_at: string;
  remaining_business_days: number | null;
  incidents: DeliveryIncident[];
};

type DeliveryIncident = {
  id: string;
  titulo: string | null;
  descripcion: string | null;
  estado: string;
  created_at: string;
  resolution: string | null;
  resolution_type: string | null;
  resolved_at: string | null;
  events: { id: string; author_type: "client" | "worker" | "system"; event_type: string; body: string; created_at: string }[];
};

const longDay = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" });
const shortDateTime = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const dayOf = (iso: string) => longDay.format(new Date(`${iso}T12:00:00Z`));

const fieldClass =
  "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
const primaryBtn =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-on-brand transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50";
const secondaryBtn =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-[13px] font-semibold text-ink transition hover:bg-surface-2";

/** Entregas pendientes de revisar de la empresa del usuario. */
export function usePendingDeliveries() {
  const [deliveries, setDeliveries] = useState<PendingDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_client_pending_deliveries");
    setDeliveries(!error && Array.isArray(data) ? (data as PendingDelivery[]) : []);
    setLoading(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { deliveries, loading, reload };
}

/**
 * Formulario de aceptación de una entrega (Fase 3.2). Mismo componente en el
 * dashboard y en el detalle del proyecto. Las reglas (plazo, pausa, quién puede
 * aceptar) las aplica la base de datos.
 */
export function DeliveryReviewCard({ delivery, onChanged, className }: { delivery: PendingDelivery; onChanged: () => void | Promise<void>; className?: string }) {
  const [mode, setMode] = useState<"accept" | "incident" | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const titleId = useId();
  const descriptionId = useId();

  const openIncidents = delivery.incidents.filter((incident) => incident.estado !== "cerrado");
  const hasOpen = openIncidents.length > 0;
  const days = delivery.remaining_business_days;
  const pauseLimit = delivery.pause_limit ?? 3;
  // El plazo solo está en pausa si la base de datos lo dice: superado el límite de
  // pausas, una incidencia abierta no lo pausa (migración 250).
  const paused = delivery.paused;
  const newIncidentPauses = paused || (delivery.pause_count ?? 0) < pauseLimit;
  const dayWord = (n: number) => (n === 1 ? "1 día hábil" : `${n} días hábiles`);

  const run = async (key: string, fn: () => PromiseLike<{ error: { message?: string } | null }>, success: string) => {
    setBusy(key);
    setError(null);
    const { error: rpcError } = await fn();
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message || "No hemos podido completar la acción. Inténtalo de nuevo.");
      return false;
    }
    toast.success(success);
    await onChanged();
    return true;
  };

  const accept = async () => {
    if (await run("accept", () => supabase.rpc("accept_project_delivery", { p_project_id: delivery.project_id }), "Entrega aceptada. Gracias.")) setMode(null);
  };

  const openIncident = async () => {
    const ok = await run(
      "incident",
      () => supabase.rpc("open_delivery_incident", { p_project_id: delivery.project_id, p_title: title.trim(), p_description: description.trim() }),
      newIncidentPauses
        ? "Incidencia abierta. El plazo queda en pausa mientras la revisamos."
        : "Incidencia abierta. La revisamos igual, pero el plazo sigue corriendo.",
    );
    if (ok) {
      setMode(null);
      setTitle("");
      setDescription("");
    }
  };

  return (
    <section
      aria-labelledby={`delivery-${delivery.acceptance_id}`}
      className={cn("min-w-0 rounded-2xl border bg-surface", hasOpen ? "border-warning-line" : "border-brand-line", className)}
    >
      <header className="flex flex-col gap-2 border-b border-line-subtle px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <PackageCheck className="h-5 w-5 shrink-0 text-brand-ink" strokeWidth={1.8} aria-hidden="true" />
          <h3 id={`delivery-${delivery.acceptance_id}`} className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">
            {delivery.review_scope === "correction" ? `Revisa lo corregido en ${delivery.project_name}` : `Revisa la entrega de ${delivery.project_name}`}
          </h3>
        </div>
        {paused ? (
          <StatusPill tone="warning">
            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Plazo en pausa
          </StatusPill>
        ) : (
          <StatusPill tone="warning">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            {days === 1 ? "Queda 1 día hábil" : `Quedan ${days ?? "—"} días hábiles`}
          </StatusPill>
        )}
      </header>

      <div className="flex flex-col gap-4 px-5 py-4 sm:px-6">
        <div>
          <p className="m-mono text-ink-muted">{delivery.review_scope === "correction" ? "Qué hemos corregido" : "Qué te entregamos"}</p>
          <p className="mt-1 whitespace-pre-wrap text-[14px] leading-6 text-ink-2 [overflow-wrap:anywhere]">
            {delivery.review_subject || delivery.delivery_note || "La versión final del proyecto, lista para usar."}
          </p>
        </div>

        {paused ? (
          <p className="rounded-lg bg-warning-bg px-3 py-2 text-[13px] leading-5 text-ink">
            Has abierto una incidencia, así que el plazo de revisión está en pausa. Cuando la resolvamos, tendrás{" "}
            {dayWord(Math.max(days ?? 0, 5))} para revisar lo corregido. Si la retiras sin que hayamos corregido nada, seguirás con{" "}
            {days === 1 ? "el día hábil" : `los ${Math.max(days ?? 1, 1)} días hábiles`} que te quedaban.
          </p>
        ) : hasOpen ? (
          <p className="rounded-lg bg-warning-bg px-3 py-2 text-[13px] leading-5 text-ink">
            Esta entrega ya ha pausado el plazo {pauseLimit} veces, que es el máximo. Revisamos tu incidencia igual, pero el plazo sigue
            corriendo hasta el {dayOf(delivery.deadline_on)} a las 23:59. No daremos la entrega por aceptada mientras haya una incidencia abierta.
          </p>
        ) : (
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-[13px] leading-5 text-ink">
            Si no nos indicas ningún problema antes del {dayOf(delivery.deadline_on)} a las 23:59, daremos la entrega por aceptada.
          </p>
        )}

        {delivery.incidents.length > 0 ? (
          <div>
            <p className="m-mono text-ink-muted">Tus incidencias</p>
            <ul className="mt-2 flex flex-col gap-3">
              {delivery.incidents.map((incident) => {
                const open = incident.estado !== "cerrado";
                return (
                  <li key={incident.id} className="rounded-lg border border-line-subtle px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-ink [overflow-wrap:anywhere]">{incident.titulo || "Incidencia"}</p>
                      <StatusPill tone={open ? "warning" : "success"}>
                        {open ? "Abierta" : incident.resolution_type === "withdrawn_by_client" ? "Retirada" : "Resuelta"}
                      </StatusPill>
                    </div>
                    <ol className="mt-2 flex flex-col gap-2 border-l border-line-subtle pl-3">
                      {incident.events.map((event) => (
                        <li key={event.id} className="text-[13px] leading-5">
                          <span className="font-medium text-ink">{event.author_type === "client" ? "Tú" : "Modira"}</span>
                          <span className="text-ink-muted"> · {shortDateTime.format(new Date(event.created_at))}</span>
                          <p className="whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]">{event.body}</p>
                        </li>
                      ))}
                    </ol>
                    {open ? (
                      <div className="mt-3 flex flex-col gap-2">
                        <label htmlFor={`reply-${incident.id}`} className="sr-only">
                          Añadir información a la incidencia
                        </label>
                        <textarea
                          id={`reply-${incident.id}`}
                          className={cn(fieldClass, "min-h-[72px]")}
                          placeholder="Añade información (opcional)"
                          maxLength={5000}
                          value={reply[incident.id] ?? ""}
                          onChange={(e) => setReply((current) => ({ ...current, [incident.id]: e.target.value }))}
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={secondaryBtn}
                            disabled={(reply[incident.id] ?? "").trim().length < 2 || busy !== null}
                            aria-busy={busy === `reply-${incident.id}`}
                            onClick={() =>
                              void run(
                                `reply-${incident.id}`,
                                () => supabase.rpc("add_client_support_ticket_comment", { p_ticket_id: incident.id, p_body: (reply[incident.id] ?? "").trim() }),
                                "Información añadida.",
                              ).then((ok) => ok && setReply((current) => ({ ...current, [incident.id]: "" })))
                            }
                          >
                            {busy === `reply-${incident.id}` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />}
                            Añadir información
                          </button>
                          <button
                            type="button"
                            className={secondaryBtn}
                            disabled={busy !== null}
                            aria-busy={busy === `withdraw-${incident.id}`}
                            onClick={() =>
                              void run(
                                `withdraw-${incident.id}`,
                                () => supabase.rpc("withdraw_delivery_incident", { p_ticket_id: incident.id }),
                                "Incidencia retirada.",
                              )
                            }
                          >
                            {busy === `withdraw-${incident.id}` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Undo2 className="h-4 w-4" aria-hidden="true" />}
                            Retirar incidencia
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} disabled={hasOpen} onClick={() => setMode("accept")} aria-describedby={hasOpen ? `accept-blocked-${delivery.acceptance_id}` : undefined}>
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Aceptar entrega
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setMode("incident")}>
              <Wrench className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Abrir incidencia
            </button>
          </div>
          {hasOpen ? (
            <p id={`accept-blocked-${delivery.acceptance_id}`} className="text-[12px] text-ink-muted">
              Podrás aceptar la entrega cuando no quede ninguna incidencia abierta.
            </p>
          ) : null}
        </div>
      </div>

      <Dialog open={mode !== null} onOpenChange={(next) => (!next && busy === null ? setMode(null) : undefined)}>
        <DialogContent className="sm:max-w-[500px]">
          {mode === "accept" ? (
            <>
              <DialogHeader>
                <DialogTitle>¿Aceptas la entrega de {delivery.project_name}?</DialogTitle>
                <DialogDescription>
                  Confirmas que funciona como se acordó. Después pondremos el servicio en marcha y empezará la garantía de 90 días.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <button type="button" className={secondaryBtn} onClick={() => setMode(null)} disabled={busy !== null}>
                  Volver
                </button>
                <button type="button" className={primaryBtn} onClick={() => void accept()} aria-busy={busy === "accept"}>
                  {busy === "accept" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                  Aceptar entrega
                </button>
              </DialogFooter>
            </>
          ) : mode === "incident" ? (
            <>
              <DialogHeader>
                <DialogTitle>Abrir una incidencia</DialogTitle>
                <DialogDescription>
                  {newIncidentPauses
                    ? "Cuéntanos qué no funciona como se acordó. Mientras la revisamos, el plazo de aceptación queda en pausa."
                    : `Cuéntanos qué no funciona como se acordó. Esta entrega ya ha pausado el plazo ${pauseLimit} veces, que es el máximo: revisaremos la incidencia igual, pero el plazo de aceptación sigue corriendo.`}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={titleId} className="text-[13px] font-medium text-ink">
                  Título
                </label>
                <input id={titleId} className={cn(fieldClass, "h-10")} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={descriptionId} className="text-[13px] font-medium text-ink">
                  Qué ocurre
                </label>
                <textarea
                  id={descriptionId}
                  className={cn(fieldClass, "min-h-[120px]")}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Qué esperabas, qué ha pasado y cómo reproducirlo."
                />
                <p className="text-xs text-ink-muted">Título de 3 caracteres o más; descripción de 10 o más.</p>
              </div>
              {error ? (
                <p role="alert" className="text-[13px] text-danger">
                  {error}
                </p>
              ) : null}
              <DialogFooter>
                <button type="button" className={secondaryBtn} onClick={() => setMode(null)} disabled={busy !== null}>
                  Volver
                </button>
                <button
                  type="button"
                  className={primaryBtn}
                  onClick={() => void openIncident()}
                  disabled={(title.trim().length < 3 || description.trim().length < 10) && busy === null}
                  aria-busy={busy === "incident"}
                >
                  {busy === "incident" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wrench className="h-4 w-4" aria-hidden="true" />}
                  Abrir incidencia
                </button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Lista de entregas pendientes; con projectId, solo la de ese proyecto. */
export default function PendingDeliveries({
  projectId,
  onChanged,
  className,
}: {
  projectId?: string;
  onChanged?: () => void;
  className?: string;
}) {
  const { deliveries, reload } = usePendingDeliveries();
  const visible = projectId ? deliveries.filter((d) => d.project_id === projectId) : deliveries;
  if (!visible.length) return null;
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {visible.map((delivery) => (
        <DeliveryReviewCard
          key={delivery.acceptance_id}
          delivery={delivery}
          onChanged={async () => {
            await reload();
            onChanged?.();
          }}
        />
      ))}
    </div>
  );
}
