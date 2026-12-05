import { RefreshCw } from "lucide-react";
import { LEGAL_LINKS } from "@/lib/legalLinks";
import { LegalDocumentConsent, type LegalDoc } from "@/components/legal/LegalDocumentConsent";

/**
 * Aceptación de las condiciones de Modira Care antes de ir a Stripe.
 *
 * Tres aceptaciones separadas y explícitas, cada una con su texto completo
 * a la vista: condiciones generales, condiciones particulares del plan y
 * acuerdo de encargo del tratamiento (art. 28 RGPD). El servidor
 * (maintenance-stripe) comprueba que los hashes mostrados son los vigentes
 * y registra las tres en legal_acceptances.
 */

type Hashes = Partial<Record<"maintenance_contract_terms" | "maintenance_specific_conditions" | "data_processing_agreement", string>>;

// Solo hay un formulario de contratación visible a la vez.
const shownHashes: Hashes = {};

/** Campos que se añaden al cuerpo de la petición a maintenance-stripe. */
export function maintenanceLegalPayload(dpaAccepted: boolean) {
  return {
    accept_data_processing_agreement: dpaAccepted,
    accepted_document_hashes: { ...shownHashes },
  };
}

function remember(doc: LegalDoc | null, accepted: boolean) {
  if (!doc) return;
  const key = doc.document_type as keyof Hashes;
  if (accepted) shownHashes[key] = doc.content_hash;
  else delete shownHashes[key];
}

export function MaintenanceLegalConsent({
  general,
  specific,
  dpa,
  onGeneralChange,
  onSpecificChange,
  onDpaChange,
  disabled = false,
}: {
  general: boolean;
  specific: boolean;
  dpa: boolean;
  onGeneralChange: (value: boolean) => void;
  onSpecificChange: (value: boolean) => void;
  onDpaChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mt-5 space-y-3 rounded-xl border border-line-subtle bg-surface-2 p-4">
      <div className="flex items-start gap-3 text-[12px] leading-5 text-ink-2">
        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
        <p>
          <strong className="font-semibold text-ink">Suscripción mensual con renovación automática, sin permanencia.</strong>{" "}
          Puedes cancelarla aquí cuando quieras: si lo haces al menos 7 días naturales antes de la renovación, no se
          cobra el siguiente mes; si no, se cobra un mes más y el servicio termina al final de ese mes. Las horas no
          usadas no se acumulan. Precio con IVA incluido. Al ser un servicio entre empresas, no hay derecho de
          desistimiento.
        </p>
      </div>

      <LegalDocumentConsent
        type="maintenance_contract_terms"
        webUrl={LEGAL_LINKS.maintenance}
        checked={general}
        disabled={disabled}
        label="He leído y acepto las condiciones generales del servicio de mantenimiento Modira Care."
        onChange={(value, doc) => {
          remember(doc, value);
          onGeneralChange(value);
        }}
      />
      <LegalDocumentConsent
        type="maintenance_specific_conditions"
        webUrl={LEGAL_LINKS.maintenancePlans}
        checked={specific}
        disabled={disabled}
        label="He leído y acepto las condiciones particulares del plan."
        onChange={(value, doc) => {
          remember(doc, value);
          onSpecificChange(value);
        }}
      />
      <LegalDocumentConsent
        type="data_processing_agreement"
        webUrl={LEGAL_LINKS.dpa}
        checked={dpa}
        disabled={disabled}
        label="En nombre de mi empresa, como responsable del tratamiento, acepto el acuerdo de encargo del tratamiento de datos con Modira."
        onChange={(value, doc) => {
          remember(doc, value);
          onDpaChange(value);
        }}
      />
    </div>
  );
}
