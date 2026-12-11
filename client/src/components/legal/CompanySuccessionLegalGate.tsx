import { useId, useState } from "react";
import { Building2, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { ModiraSymbol } from "@/components/modira/ModiraLogo";
import { LEGAL_LINKS } from "@/lib/legalLinks";
import { LegalDocumentConsent, type LegalDoc, type LegalDocType } from "@/components/legal/LegalDocumentConsent";

/**
 * 266 · Tras un cambio de empresa aprobado, la empresa nueva acepta de nuevo, a su
 * nombre, el acuerdo de encargo y las condiciones de Care y hosting que tiene en
 * vigor. Se pide en la siguiente entrada al portal; mientras tanto los servicios
 * siguen funcionando (no cambia el estado de la cuenta ni ningún contrato).
 * El servidor (accept_company_succession_legal) comprueba la huella de cada texto.
 */

export type SuccessionLegalStatus = {
  company_id: string;
  pending: boolean;
  predecessor_name?: string | null;
  documents: Array<{ document_type: LegalDocType; title: string | null; version: string | null; satisfied: boolean }>;
};

export async function fetchSuccessionLegalStatus(): Promise<SuccessionLegalStatus | null> {
  const { data, error } = await supabase.rpc("get_company_succession_legal_status");
  if (error) {
    // No es una barrera de seguridad: si no se puede comprobar, no se bloquea el portal.
    console.warn("[succession] estado de las condiciones no disponible", error.message);
    return null;
  }
  return data as SuccessionLegalStatus;
}

const COPY: Record<LegalDocType, { label: string; web: string; short: string }> = {
  data_processing_agreement: {
    label: "En nombre de mi empresa, como responsable del tratamiento, acepto el acuerdo de encargo del tratamiento de datos con Modira.",
    web: LEGAL_LINKS.dpa,
    short: "el acuerdo de encargo del tratamiento",
  },
  contract_terms: {
    label: "En nombre de mi empresa, acepto las condiciones generales de contratación de proyectos y hosting.",
    web: LEGAL_LINKS.contract,
    short: "las condiciones de proyectos y hosting",
  },
  maintenance_contract_terms: {
    label: "En nombre de mi empresa, acepto las condiciones generales del servicio de mantenimiento Modira Care.",
    web: LEGAL_LINKS.maintenance,
    short: "las condiciones generales de Modira Care",
  },
  maintenance_specific_conditions: {
    label: "En nombre de mi empresa, acepto las condiciones particulares de los planes Modira Care.",
    web: LEGAL_LINKS.maintenancePlans,
    short: "las condiciones particulares de Modira Care",
  },
};

export default function CompanySuccessionLegalGate({
  status,
  onAccepted,
  onSignOut,
}: {
  status: SuccessionLegalStatus;
  onAccepted: () => void;
  onSignOut: () => void;
}) {
  const required = status.documents.filter((d) => !d.satisfied);
  const [accepted, setAccepted] = useState<Partial<Record<LegalDocType, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hintId = useId();
  const missing = required.filter((d) => !accepted[d.document_type]);
  const complete = missing.length === 0;

  const toggle = (type: LegalDocType, value: boolean, doc: LegalDoc | null) => {
    setAccepted((prev) => {
      const next = { ...prev };
      if (value && doc) next[type] = doc.content_hash;
      else delete next[type];
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!complete || saving) return;
    setSaving(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc("accept_company_succession_legal", { p_expected_hashes: accepted });
    setSaving(false);
    if (rpcError) {
      setError(
        `${rpcError.message || "No se ha podido registrar la aceptación."} Si vuelve a pasar, recarga la página o escríbenos a info@modira.es.`,
      );
      return;
    }
    onAccepted();
  };

  return (
    <main className="flex min-h-dvh justify-center bg-canvas px-4 py-10">
      <form onSubmit={submit} className="flex w-full max-w-2xl flex-col gap-5" aria-labelledby={`${hintId}-title`}>
        <ModiraSymbol size={32} className="text-ink" />
        <div className="flex flex-col gap-2">
          <h1 id={`${hintId}-title`} className="text-[30px] font-bold leading-tight text-ink">
            Acepta las condiciones a nombre de tu empresa
          </h1>
          <p className="flex items-start gap-2 text-sm leading-6 text-ink-2">
            <Building2 className="mt-1 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>
              Aprobamos el cambio de empresa
              {status.predecessor_name ? <> (antes, «{status.predecessor_name}»)</> : null} y tus servicios pasaron a la
              empresa nueva. Para seguir, acepta a su nombre los documentos que tiene en vigor. Tus servicios siguen
              funcionando con normalidad mientras tanto.
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {required.map((d) => (
            <LegalDocumentConsent
              key={d.document_type}
              type={d.document_type}
              webUrl={COPY[d.document_type]?.web}
              checked={Boolean(accepted[d.document_type])}
              disabled={saving}
              label={COPY[d.document_type]?.label ?? "Acepto este documento en nombre de mi empresa."}
              onChange={(value, doc) => toggle(d.document_type, value, doc)}
            />
          ))}
        </div>

        {!complete ? (
          <p id={hintId} role="status" className="text-sm text-ink-2">
            {missing.length === required.length
              ? `Para continuar, abre y marca ${required.length === 1 ? "la casilla" : `las ${required.length} casillas`}.`
              : `Falta aceptar ${missing.map((d) => COPY[d.document_type]?.short ?? d.title).join(", ")}.`}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            className="bg-brand font-semibold text-on-brand hover:bg-brand-hover/90"
            disabled={!complete}
            aria-describedby={!complete ? hintId : undefined}
            aria-busy={saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {saving ? "Registrando…" : "Aceptar y continuar"}
          </Button>
          <Button type="button" variant="ghost" onClick={onSignOut} disabled={saving}>
            Cerrar sesión
          </Button>
        </div>
        <p className="text-xs text-ink-muted">
          Se registran a nombre de tu empresa la versión vigente de cada documento y su huella, con la fecha.
        </p>
      </form>
    </main>
  );
}
