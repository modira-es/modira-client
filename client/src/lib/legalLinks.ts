/**
 * Enlaces a los documentos legales publicados en la web pública.
 * Los textos viven en Supabase (legal_documents) y www.modira.es/legal/* muestra
 * siempre la versión vigente, que es la que registran las RPC de aceptación.
 */
export const LEGAL_SITE = "https://www.modira.es";

export const LEGAL_LINKS = {
  terms: `${LEGAL_SITE}/legal/terminos`,
  privacy: `${LEGAL_SITE}/legal/privacidad`,
  cookies: `${LEGAL_SITE}/legal/cookies`,
  contract: `${LEGAL_SITE}/legal/condiciones-contratacion`,
  dpa: `${LEGAL_SITE}/legal/encargo-tratamiento`,
  maintenance: `${LEGAL_SITE}/legal/mantenimiento`,
  maintenancePlans: `${LEGAL_SITE}/legal/mantenimiento-planes`,
} as const;
