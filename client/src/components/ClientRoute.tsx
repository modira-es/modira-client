import { ReactNode, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import ClientShell from "@/components/ClientShell";
import { ModiraSymbol } from "@/components/modira/ModiraLogo";

interface ClientRouteProps {
  children: ReactNode;
}

/*
 * Guard de navegación del área de cliente.
 *
 * No es la barrera de seguridad: la BD (RLS/RPC con
 * current_user_is_active()) es la que impide el acceso a datos de una
 * cuenta no activa. Aquí solo se evita mostrar el área privada a una
 * sesión cuya cuenta está pendiente de requisitos legales o bloqueada,
 * de forma coherente con el login (Auth.tsx / getRegistrationStatus).
 *
 * Solo se recuerda el estado "active" ya verificado para no repetir la
 * RPC en cada cambio de ruta; cualquier otro estado se vuelve a
 * consultar (p. ej. tras completar los requisitos legales). La
 * verificación caduca a los 5 minutos y se repite al volver a la
 * pestaña, para que un bloqueo aplicado durante la sesión cierre el área.
 */
let verifiedActiveUserId: string | null = null;
let verifiedAt = 0;
const VERIFIED_TTL_MS = 5 * 60 * 1000;
const FOCUS_RECHECK_MIN_MS = 60 * 1000;

const isVerified = (userId: string | null) =>
  !!userId &&
  verifiedActiveUserId === userId &&
  Date.now() - verifiedAt < VERIFIED_TTL_MS;

type GuardState = "checking" | "allowed" | "denied";

export default function ClientRoute({
  children,
}: ClientRouteProps) {
  const {
    user,
    loading: authLoading,
    getRegistrationStatus,
    signOut,
  } = useAuth();
  const [, setLocation] = useLocation();
  const userId = user?.id ?? null;

  const [guardState, setGuardState] = useState<GuardState>(() =>
    isVerified(user?.id ?? null) ? "allowed" : "checking",
  );
  const [recheck, setRecheck] = useState(0);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - verifiedAt < FOCUS_RECHECK_MIN_MS) return;
      verifiedActiveUserId = null;
      setRecheck((n) => n + 1);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!userId) {
      verifiedActiveUserId = null;
      setGuardState("denied");
      setLocation("/auth");
      return;
    }

    if (isVerified(userId)) {
      setGuardState("allowed");
      return;
    }

    let cancelled = false;
    // Una re-verificación en segundo plano no oculta el contenido ya
    // autorizado; solo el resultado negativo lo retira.
    setGuardState((current) => (current === "allowed" ? current : "checking"));

    const verifyAccountStatus = async () => {
      const statusResult = await getRegistrationStatus();

      if (cancelled) return;

      if (statusResult.success && statusResult.status === "active") {
        verifiedActiveUserId = userId;
        verifiedAt = Date.now();
        setGuardState("allowed");
        return;
      }

      verifiedActiveUserId = null;
      setGuardState("denied");

      if (statusResult.success && statusResult.status === "pending_legal") {
        toast.info(
          "Inicia sesión para completar los requisitos legales y activar tu cuenta.",
        );
      } else if (statusResult.success && statusResult.status === "blocked") {
        toast.error(
          "Tu cuenta está bloqueada. Contacta con soporte si crees que es un error.",
        );
      } else {
        toast.error(
          statusResult.error ||
            "No se ha podido comprobar el estado de tu cuenta.",
        );
      }

      // Igual que en el login: sin cuenta activa no se mantiene la sesión
      // en el área privada. El usuario pending_legal completa los
      // requisitos tras volver a iniciar sesión.
      await signOut();

      if (!cancelled) {
        setLocation("/auth");
      }
    };

    void verifyAccountStatus();

    return () => {
      cancelled = true;
    };
  }, [userId, authLoading, getRegistrationStatus, signOut, setLocation, recheck]);

  if (authLoading || (user && guardState === "checking")) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-canvas"
        role="status"
        aria-live="polite"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <ModiraSymbol size={40} className="animate-pulse text-ink" />
          <p className="text-sm text-ink-muted">Comprobando acceso…</p>
        </div>
      </div>
    );
  }

  if (!user || guardState !== "allowed") {
    return null;
  }

  return <ClientShell>{children}</ClientShell>;
}
