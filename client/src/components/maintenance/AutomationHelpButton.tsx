import { useId, useState } from "react";
import { Link } from "wouter";
import { FileText, LifeBuoy, Loader2, ShieldCheck, Wrench } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SUPPORT_MODE_INFO, type SupportMode } from "@/components/maintenance/serviceOverview";

const MODE_ICON = { warranty: ShieldCheck, maintenance: Wrench, quote: FileText } as const;

const fieldClass =
  "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-ink placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

/**
 * Botón de ayuda de una automatización (Fase 3.3). El texto y el tipo de
 * solicitud dependen de lo contratado, pero la decisión final la toma el
 * servidor (create_automation_support_request): aquí solo se informa.
 */
export default function AutomationHelpButton({
  automationId,
  automationName,
  mode,
  remainingMinutes,
  openIncidentSummary,
  onCreated,
  className,
}: {
  automationId: string;
  automationName: string;
  mode: SupportMode;
  remainingMinutes?: number | null;
  openIncidentSummary?: string | null;
  onCreated?: () => void;
  className?: string;
}) {
  const info = SUPPORT_MODE_INFO[mode];
  const Icon = MODE_ICON[mode];
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const start = () => {
    setTitle(mode === "quote" ? `Presupuesto de corrección: ${automationName}` : `Fallo en ${automationName}`);
    setDescription(
      openIncidentSummary
        ? `Incidencia abierta: ${openIncidentSummary}\n\nQué estoy viendo: `
        : "",
    );
    setError(null);
    setOpen(true);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc("create_automation_support_request", {
      p_automation_id: automationId,
      p_titulo: title.trim(),
      p_descripcion: description.trim(),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message || "No hemos podido enviar la solicitud. Inténtalo de nuevo.");
      return;
    }
    toast.success(mode === "quote" ? "Solicitud enviada. Te prepararemos un presupuesto." : "Solicitud enviada. La verás en Soporte.");
    setOpen(false);
    onCreated?.();
  };

  const invalid = title.trim().length < 3 || description.trim().length < 10;
  const hours = remainingMinutes != null ? Math.max(0, remainingMinutes) / 60 : null;

  return (
    <>
      <button
        type="button"
        onClick={start}
        className={cn(
          "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-semibold transition",
          mode === "quote"
            ? "border border-line bg-surface text-ink hover:bg-surface-2"
            : "bg-brand text-on-brand hover:bg-brand-hover",
          className,
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        {info.button}
      </button>

      <Dialog open={open} onOpenChange={(next) => (!busy ? setOpen(next) : undefined)}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{info.title}</DialogTitle>
            <DialogDescription>{info.description}</DialogDescription>
          </DialogHeader>

          {mode === "maintenance" && hours != null ? (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
              Te quedan {hours.toLocaleString("es-ES", { maximumFractionDigits: 1 })} h en el periodo actual de tu plan.
            </p>
          ) : null}
          {mode === "quote" ? (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-5 text-ink-2">
              Con un plan de mantenimiento, las correcciones entran en las horas del plan.{" "}
              <Link href="/area-cliente/mantenimiento/planes" className="font-semibold text-brand-ink underline underline-offset-2">
                Ver planes de mantenimiento
              </Link>
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={titleId} className="text-[13px] font-medium text-ink">
              Asunto
            </label>
            <input id={titleId} className={cn(fieldClass, "h-10")} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={descriptionId} className="text-[13px] font-medium text-ink">
              Qué ocurre
            </label>
            <textarea
              id={descriptionId}
              className={cn(fieldClass, "min-h-[120px]")}
              value={description}
              maxLength={5000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuéntanos qué esperabas y qué ha pasado, y desde cuándo."
            />
            <p className="text-xs text-ink-muted">Mínimo 10 caracteres.</p>
          </div>

          {error ? (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line px-4 text-[13px] font-semibold text-ink hover:bg-surface-2"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={invalid && !busy}
              aria-busy={busy}
              className={cn(
                "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-50",
                busy && "pointer-events-none",
              )}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LifeBuoy className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
              Enviar solicitud
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
