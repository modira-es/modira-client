import { useEffect, useState } from "react";
import { useLocation } from "wouter";

import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

/**
 * Cuántas cosas esperan al cliente en cada sección (insignias del menú).
 * Mismos criterios que el Resumen (ClientArea):
 * - Presupuestos: estado "pendiente".
 * - Facturación: estado "pendiente" o "vencida".
 * Solo cuenta (head: true): no descarga filas. RLS decide qué ve el cliente.
 * Se refresca al cambiar de sección, como mucho cada 30 s.
 */
export type ClientAttention = {
  quotations: number;
  invoices: number;
};

const REFRESH_MS = 30_000;

// El armazón se monta de nuevo en cada ruta: la caché vive en el módulo.
let cache: { userId: string; companyId: string | null; counts: ClientAttention; at: number } | null = null;

export function useClientAttention(): ClientAttention {
  const { user } = useAuth();
  const [location] = useLocation();
  const [counts, setCounts] = useState<ClientAttention>(() =>
    cache && user && cache.userId === user.id ? cache.counts : { quotations: 0, invoices: 0 },
  );

  useEffect(() => {
    if (!user) return;
    if (cache?.userId === user.id && Date.now() - cache.at < REFRESH_MS) {
      setCounts(cache.counts);
      return;
    }
    let cancelled = false;

    const run = async () => {
      try {
        let companyId: string | null;
        if (cache?.userId === user.id) {
          companyId = cache.companyId;
        } else {
          const { data } = await supabase
            .from("profiles")
            .select("company_id")
            .eq("id", user.id)
            .maybeSingle();
          companyId = (data as { company_id?: string | null } | null)?.company_id ?? null;
        }

        const invoicesQuery = supabase
          .from("invoices")
          .select("id", { count: "exact", head: true })
          .in("estado", ["pendiente", "vencida", "Pendiente", "Vencida"]);

        const [quotationsResult, invoicesResult] = await Promise.all([
          companyId
            ? supabase
                .from("quotations")
                .select("id", { count: "exact", head: true })
                .eq("company_id", companyId)
                .in("estado", ["pendiente", "Pendiente"])
            : Promise.resolve({ count: 0 }),
          companyId ? invoicesQuery.eq("company_id", companyId) : invoicesQuery.eq("user_id", user.id),
        ]);

        const next = {
          quotations: quotationsResult.count ?? 0,
          invoices: invoicesResult.count ?? 0,
        };
        cache = { userId: user.id, companyId, counts: next, at: Date.now() };
        if (!cancelled) setCounts(next);
      } catch {
        /* Las insignias son una ayuda: si fallan, el menú sigue funcionando. */
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [user, location]);

  return counts;
}
