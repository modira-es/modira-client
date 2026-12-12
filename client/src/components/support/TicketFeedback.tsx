import { useEffect, useState } from "react";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { LEGAL_LINKS } from "@/lib/legalLinks";

/**
 * Valoración opcional de una solicitud cerrada (migración 280). Una sola vez por
 * ticket. La base de datos solo la acepta con la información de privacidad 3.3
 * en vigor; si aún no lo está, el bloque no se muestra.
 */
type Feedback = { rating: number; comment: string | null };

const LABELS = ["Muy mala", "Mala", "Correcta", "Buena", "Muy buena"];

export default function TicketFeedback({ ticketId }: { ticketId: string }) {
  const [state, setState] = useState<"loading" | "hidden" | "form" | "done">("loading");
  const [existing, setExisting] = useState<Feedback | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("support_ticket_feedback").select("rating,comment").eq("ticket_id", ticketId).maybeSingle(),
      supabase.rpc("privacy_information_at_least", { p_version: "3.3" }),
    ]).then(([f, p]) => {
      if (!active) return;
      if (f.data) {
        setExisting(f.data as Feedback);
        setState("done");
      } else {
        setState(!f.error && p.data === true ? "form" : "hidden");
      }
    });
    return () => {
      active = false;
    };
  }, [ticketId]);

  if (state === "loading" || state === "hidden") return null;

  if (state === "done" && existing) {
    return (
      <div className="border border-line-subtle bg-surface-2 px-4 py-3 text-xs text-ink-2">
        Has valorado esta atención con <span className="font-semibold text-ink">{existing.rating} de 5</span>. Gracias.
      </div>
    );
  }

  const submit = async () => {
    if (!rating || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("submit_support_ticket_feedback", {
      p_ticket_id: ticketId,
      p_rating: rating,
      p_comment: comment.trim() || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setExisting({ rating, comment: comment.trim() || null });
    setState("done");
    toast.success("Gracias por tu valoración.");
  };

  return (
    <fieldset className="border border-line-subtle px-4 py-4">
      <legend className="px-1 text-[13px] font-semibold text-ink">¿Qué tal te hemos atendido? (opcional)</legend>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Valoración de 1 a 5">
        {LABELS.map((label, i) => {
          const value = i + 1;
          const on = value <= rating;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} de 5: ${label}`}
              title={label}
              onClick={() => setRating(value)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Star className={`h-5 w-5 ${on ? "fill-current text-brand" : ""}`} strokeWidth={1.75} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {rating ? <p className="mt-1 text-xs text-ink-2">{LABELS[rating - 1]}</p> : null}
      <label htmlFor={`feedback-${ticketId}`} className="mt-3 block text-xs font-medium text-ink">
        Comentario (opcional)
      </label>
      <textarea
        id={`feedback-${ticketId}`}
        maxLength={1000}
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink"
      />
      <p className="mt-2 text-[11px] leading-4 text-ink-muted">
        Solo la puede ver el equipo de soporte de Modira para mejorar la atención.{" "}
        <a href={LEGAL_LINKS.privacy} target="_blank" rel="noreferrer" className="underline">
          Información de privacidad
        </a>
        .
      </p>
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!rating}
        aria-busy={busy}
        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
        Enviar valoración
      </button>
    </fieldset>
  );
}
