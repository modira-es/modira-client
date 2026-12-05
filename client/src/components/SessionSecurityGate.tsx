import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";

import { AuthLayout } from "@/components/modira/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

/**
 * Puerta de seguridad de sesión.
 *
 * La autoridad es la BD (migración 208): `current_session_security_block()`
 * cierra RLS y RPC mientras la sesión tenga un paso pendiente. Este componente
 * solo pregunta a la BD qué falta y muestra ese paso en lugar de la aplicación:
 *  - password_change_required: la cuenta la creó otra persona y debe fijar
 *    su propia contraseña;
 *  - mfa_challenge_required: tiene MFA activo y la sesión aún no es aal2;
 *  - mfa_enrollment_required: Dirección ha exigido MFA a los trabajadores.
 */
type Block = "password_change_required" | "mfa_challenge_required" | "mfa_enrollment_required" | null;

const RECHECK_MS = 5 * 60 * 1000;

function passwordProblem(password: string): string | null {
  if (password.length < 12) return "Usa al menos 12 caracteres.";
  if (password.length > 72) return "Usa como máximo 72 caracteres.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return "Combina mayúsculas y minúsculas.";
  if (!/\d/.test(password)) return "Incluye al menos un número.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Incluye al menos un símbolo.";
  return null;
}

function friendlyAuthError(error: unknown, fallback: string): string {
  const message = (error as { message?: string })?.message ?? "";
  if (/same.*password|different from the old/i.test(message)) return "La nueva contraseña debe ser distinta de la asignada.";
  if (/weak|pwned|leaked/i.test(message)) return "Esa contraseña aparece en filtraciones conocidas o es débil. Elige otra.";
  if (/invalid.*(code|totp)|expired/i.test(message)) return "El código no es válido o ha caducado. Escribe el código actual de tu app.";
  if (/rate|too many/i.test(message)) return "Demasiados intentos. Espera un minuto y vuelve a probar.";
  if (/reauth/i.test(message)) return "Por seguridad, cierra sesión y vuelve a entrar antes de cambiar la contraseña.";
  return fallback;
}

export default function SessionSecurityGate({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const [block, setBlock] = useState<Block>(null);
  const [checked, setChecked] = useState(false);

  const check = useCallback(async () => {
    if (!user) {
      setBlock(null);
      setChecked(true);
      return;
    }
    const { data, error } = await supabase.rpc("get_current_session_security_status");
    if (!error && data && typeof data === "object") {
      setBlock(((data as { block?: Block }).block ?? null) as Block);
    }
    // Si la consulta falla no se bloquea aquí: la BD sigue denegando datos.
    setChecked(true);
  }, [user]);

  useEffect(() => {
    void check();
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => void check(), RECHECK_MS);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [check]);

  if (!user || !checked || block === null) return <>{children}</>;

  const done = () => {
    // Recarga completa: AuthContext vuelve a pedir trabajador, roles y permisos
    // con la sesión ya desbloqueada.
    window.location.assign("/area-cliente");
  };

  return (
    <AuthLayout audience="client">
      <div className="w-full max-w-[420px]">
        {block === "password_change_required" && <ForcedPasswordChange onDone={done} />}
        {block === "mfa_challenge_required" && <MfaChallenge onDone={done} />}
        {block === "mfa_enrollment_required" && (
          <>
            <h1 className="m-h3 text-ink">Activa la verificación en dos pasos</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Es necesario un segundo factor para acceder a tu área. Solo tienes que hacerlo una vez.
            </p>
            <div className="mt-5">
              <MfaEnrollment onDone={done} />
            </div>
          </>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-6 inline-flex items-center gap-1.5 text-sm text-brand-ink hover:underline"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </AuthLayout>
  );
}

function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

function ForcedPasswordChange({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await supabase.auth.refreshSession();
      onDone();
    } catch (e) {
      setError(friendlyAuthError(e, "No se ha podido cambiar la contraseña. Inténtalo de nuevo."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-brand-soft text-brand-ink">
        <KeyRound className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="m-h3 text-ink">Crea tu propia contraseña</h1>
      <p className="text-sm text-ink-muted">
        Tu cuenta se dio de alta con una contraseña asignada por otra persona. Antes de continuar, elige una que solo conozcas tú.
      </p>
      <div>
        <label htmlFor="gate-new-password" className="mb-1 block text-sm font-semibold text-ink-2">Nueva contraseña</label>
        <Input
          id="gate-new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          maxLength={72}
          required
          disabled={busy}
          aria-describedby="gate-password-hint"
        />
        <p id="gate-password-hint" className="mt-1 text-xs text-ink-muted">
          Mínimo 12 caracteres con mayúsculas, minúsculas, un número y un símbolo.
        </p>
      </div>
      <div>
        <label htmlFor="gate-confirm-password" className="mb-1 block text-sm font-semibold text-ink-2">Repite la contraseña</label>
        <Input
          id="gate-confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          maxLength={72}
          required
          disabled={busy}
        />
      </div>
      <ErrorText message={error} />
      <Button type="submit" className="w-full" aria-busy={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {busy ? "Guardando contraseña" : "Guardar y continuar"}
      </Button>
    </form>
  );
}

function CodeInput({ id, value, onChange, disabled }: { id: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      disabled={disabled}
      required
      className="tracking-[0.4em] text-center font-mono text-lg"
    />
  );
}

function MfaChallenge({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError("Escribe los 6 dígitos de tu app de autenticación.");
    setBusy(true);
    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      const factor = factors?.totp?.find((f) => f.status === "verified");
      if (!factor) throw new Error("No hay un factor verificado.");
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (verifyError) throw verifyError;
      onDone();
    } catch (e) {
      setError(friendlyAuthError(e, "No se ha podido verificar el código."));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-brand-soft text-brand-ink">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="m-h3 text-ink">Verificación en dos pasos</h1>
      <p className="text-sm text-ink-muted">Escribe el código de 6 dígitos que muestra tu app de autenticación.</p>
      <div>
        <label htmlFor="gate-mfa-code" className="mb-1 block text-sm font-semibold text-ink-2">Código</label>
        <CodeInput id="gate-mfa-code" value={code} onChange={setCode} disabled={busy} />
      </div>
      <ErrorText message={error} />
      <Button type="submit" className="w-full" aria-busy={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {busy ? "Verificando" : "Verificar y continuar"}
      </Button>
    </form>
  );
}

/** Alta de un factor TOTP. Se usa en la puerta y en «Mi espacio». */
export function MfaEnrollment({ onDone }: { onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      // Retira altas a medias (factores sin verificar) antes de empezar otra.
      const { data: factors } = await supabase.auth.mfa.listFactors();
      for (const f of factors?.all ?? []) {
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Modira ${new Date().toISOString().slice(0, 10)}`,
      });
      if (enrollError) throw enrollError;
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    } catch (e) {
      setError(friendlyAuthError(e, "No se ha podido iniciar el alta del segundo factor."));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (!factorId) return;
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError("Escribe los 6 dígitos de tu app de autenticación.");
    setBusy(true);
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (verifyError) throw verifyError;
      onDone();
    } catch (e) {
      setError(friendlyAuthError(e, "No se ha podido verificar el código."));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  if (!factorId) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-muted">
          Necesitas una app de autenticación (Google Authenticator, Microsoft Authenticator, 1Password…).
        </p>
        <ErrorText message={error} />
        <Button type="button" onClick={() => void start()} aria-busy={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Configurar la verificación en dos pasos
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-4" noValidate>
      <p className="text-sm text-ink-muted">Escanea el código con tu app y escribe el código de 6 dígitos que aparece.</p>
      {qr && (
        <img
          src={qr}
          alt="Código QR para añadir Modira a tu app de autenticación"
          width={176}
          height={176}
          className="rounded-md border border-line bg-white p-2"
        />
      )}
      {secret && (
        <p className="text-xs text-ink-muted">
          ¿No puedes escanear? Introduce esta clave: <code className="break-all font-mono text-ink">{secret}</code>
        </p>
      )}
      <div>
        <label htmlFor="enroll-mfa-code" className="mb-1 block text-sm font-semibold text-ink-2">Código</label>
        <CodeInput id="enroll-mfa-code" value={code} onChange={setCode} disabled={busy} />
      </div>
      <ErrorText message={error} />
      <Button type="submit" aria-busy={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {busy ? "Verificando" : "Activar"}
      </Button>
    </form>
  );
}
