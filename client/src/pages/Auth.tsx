import { LEGAL_LINKS } from "@/lib/legalLinks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AuthLayout } from "@/components/modira/AuthLayout";
import { Input } from "@/components/ui/input";
import { Link, useLocation } from "wouter";
import {
  AlertCircle,
  CheckCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Turnstile,
  type TurnstileInstance,
} from "@marsidev/react-turnstile";

type AuthMode =
  | "login"
  | "register"
  | "forgot-password"
  | "complete-legal";

export default function Auth() {
  const [, setLocation] = useLocation();

  const {
    signIn,
    signUp,
    resetPassword,
    completeRegistrationLegalRequirements,
    getRegistrationStatus,
    signOut,
    loading: authLoading,
  } = useAuth();

  const [mode, setMode] =
    useState<AuthMode>("login");

  const [showPassword, setShowPassword] =
    useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [captchaToken, setCaptchaToken] =
    useState<string | null>(null);

  const loginCaptchaRef =
    useRef<TurnstileInstance | null>(null);

  const [loginForm, setLoginForm] = useState({
    email: "",
    password: "",
  });

  const [registerForm, setRegisterForm] =
    useState({
      nombre: "",
      email: "",
      password: "",
      confirmPassword: "",
      empresa: "",
    });

  const [forgotForm, setForgotForm] =
    useState({
      email: "",
    });

  /*
   * Requisitos legales seleccionados para el registro.
   *
   * No se envían documentos, versiones, hashes ni IP al backend.
   * Solo se utiliza el estado de las dos casillas obligatorias
   * para permitir al usuario avanzar en la interfaz.
   */
  const [legalAccepted, setLegalAccepted] =
    useState({
      terms: false,
      privacy: false,
    });
const [ageConfirmed, setAgeConfirmed] =
  useState(false);
  const handleLogin = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError(null);
    setSuccess(null);

    if (!captchaToken) {
      setError(
        "Completa la verificación de seguridad antes de iniciar sesión."
      );
      return;
    }

    setLoading(true);

    try {
      const result = await signIn(
        loginForm.email,
        loginForm.password,
        captchaToken
      );

      if (!result.success) {
        setError(
          result.error ||
            "Error al iniciar sesión"
        );
        return;
      }

      /*
       * Una vez autenticado, comprobamos si la cuenta
       * necesita completar los requisitos legales.
       */
      const statusResult =
        await getRegistrationStatus();

      if (!statusResult.success) {
        // Sin estado verificado no se mantiene la sesión abierta.
        await signOut();
        setError(
          statusResult.error ||
            "No se ha podido comprobar el estado del registro."
        );
        return;
      }

      if (
        statusResult.status ===
        "pending_legal"
      ) {
        setMode("complete-legal");
        setSuccess(
          "Tu correo ha sido confirmado. Completa ahora los requisitos legales para activar tu cuenta."
        );
        return;
      }

      // Cuenta bloqueada (o estado desconocido): no se mantiene la
      // sesión. La BD ya impide el acceso a datos; aquí se informa.
      if (statusResult.status !== "active") {
        await signOut();
        setError(
          statusResult.status === "blocked"
            ? "Tu cuenta está bloqueada. Contacta con soporte si crees que es un error."
            : "No se ha podido verificar el estado de tu cuenta."
        );
        return;
      }

      setSuccess(
        "¡Iniciaste sesión exitosamente!"
      );

      setTimeout(() => {
        setLocation("/area-cliente");
      }, 1500);
    } catch (err: any) {
      setError(
        err.message ||
          "Error al iniciar sesión"
      );
    } finally {
      setLoading(false);

      setCaptchaToken(null);
      loginCaptchaRef.current?.reset();
    }
  };

  const handleRegister = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError(null);
    setSuccess(null);

    if (!registerForm.nombre.trim()) {
      setError("El nombre es requerido");
      return;
    }

    if (!registerForm.email.includes("@")) {
      setError(
        "El correo electrónico no es válido"
      );
      return;
    }

    if (registerForm.password.length < 10) {
      setError(
        "La contraseña debe tener al menos 10 caracteres"
      );
      return;
    }

    if (
      registerForm.password !==
      registerForm.confirmPassword
    ) {
      setError(
        "Las contraseñas no coinciden"
      );
      return;
    }

    if (!legalAccepted.terms) {
      setError(
        "Debes aceptar las Condiciones de Uso de MODIRA."
      );
      return;
    }

    if (!legalAccepted.privacy) {
      setError(
        "Debes confirmar que has sido informado/a sobre el tratamiento de tus datos personales."
      );
      return;
    }
if (!ageConfirmed) {
  setError(
    "Debes declarar que eres mayor de edad para crear una cuenta."
  );
  return;
}
    if (!captchaToken) {
      setError(
        "Completa la verificación de seguridad antes de registrarte."
      );
      return;
    }

    setLoading(true);

    try {
     const result = await signUp(
  registerForm.email,
  registerForm.password,
  registerForm.nombre,
  registerForm.empresa,
  ageConfirmed,
  captchaToken
);

      if (!result.success) {
        setError(
          result.error ||
            "Error al registrarse"
        );
        return;
      }

      /*
       * Las casillas son obligatorias para permitir el registro,
       * pero todavía NO llamamos a la RPC legal aquí.
       *
       * Con confirmación de email obligatoria, signUp() puede
       * no proporcionar una sesión autenticada. La RPC se
       * ejecutará después de confirmar el correo e iniciar sesión.
       */
      setSuccess(
        "¡Registro iniciado! Hemos enviado un correo electrónico para confirmar tu cuenta. Después de confirmarlo, inicia sesión para completar el registro."
      );

      setTimeout(() => {
        setMode("login");

        setLoginForm({
          email: registerForm.email,
          password: "",
        });

        setRegisterForm({
          nombre: "",
          email: "",
          password: "",
          confirmPassword: "",
          empresa: "",
        });

        setLegalAccepted({
          terms: false,
          privacy: false,
        });
setAgeConfirmed(false);
        setCaptchaToken(null);
      }, 2500);
    } catch (err: any) {
      setError(
        err.message ||
          "Error al registrarse"
      );
    } finally {
      setLoading(false);
      setCaptchaToken(null);
    }
  };

  const handleCompleteLegal = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError(null);
    setSuccess(null);

    if (!legalAccepted.terms) {
      setError(
        "Debes aceptar las Condiciones de Uso de MODIRA."
      );
      return;
    }

    if (!legalAccepted.privacy) {
      setError(
        "Debes confirmar que has sido informado/a sobre el tratamiento de tus datos personales."
      );
      return;
    }

    setLoading(true);

    try {
      const result =
  await completeRegistrationLegalRequirements(
    legalAccepted.terms,
    legalAccepted.privacy
  );

      if (!result.success) {
        setError(
          result.error ||
            "No se han podido completar los requisitos legales del registro."
        );
        return;
      }

      setSuccess(
        "¡Registro completado correctamente! Tu cuenta ya está activa."
      );

      setTimeout(() => {
        setLocation("/area-cliente");
      }, 1200);
    } catch (err: any) {
      setError(
        err.message ||
          "No se han podido completar los requisitos legales del registro."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError(null);
    setSuccess(null);

    if (!captchaToken) {
      setError(
        "Completa la verificación de seguridad antes de solicitar la recuperación."
      );
      return;
    }

    setLoading(true);

    try {
      const result = await resetPassword(
        forgotForm.email,
        captchaToken
      );

      if (!result.success) {
        setError(
          result.error ||
            "Error al solicitar recuperación de contraseña"
        );
        return;
      }

      setSuccess(
        "Si existe una cuenta asociada a este correo, recibirás un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y la carpeta de spam."
      );

      setTimeout(() => {
        setMode("login");
        setForgotForm({ email: "" });
        setCaptchaToken(null);
      }, 2000);
    } catch (err: any) {
      setError(
        err.message ||
          "Error al solicitar recuperación de contraseña"
      );
    } finally {
      setLoading(false);
    }
  };

  const legalComplete =
    legalAccepted.terms &&
    legalAccepted.privacy;

  return (
    <AuthLayout audience="client">
      <div className="rounded-[10px] border border-line-subtle bg-surface">
        <div className="p-6 sm:p-8">

          <div className="mb-8 text-center">
            <h1 className="m-h1 mb-1 text-ink">Área de clientes</h1>

            <p className="text-ink-2">
              {mode === "login"
                ? "Inicia sesión en tu cuenta"
                : mode === "register"
                ? "Crea una nueva cuenta"
                : mode === "complete-legal"
                ? "Completa tu registro"
                : "Recupera tu contraseña"}
            </p>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-danger-bg border-l-4 border-danger rounded">
              <div className="flex gap-3">
                <AlertCircle className="h-5 w-5 text-danger flex-shrink-0 mt-0.5" />

                <p className="text-sm text-danger">
                  {error}
                </p>
              </div>
            </div>
          )}

          {success && (
            <div className="mb-6 p-4 bg-success-bg border-l-4 border-success rounded">
              <div className="flex gap-3">
                <CheckCircle className="h-5 w-5 text-success flex-shrink-0 mt-0.5" />

                <p className="text-sm text-success">
                  {success}
                </p>
              </div>
            </div>
          )}

          {mode === "login" && (
            <form
              onSubmit={handleLogin}
              className="space-y-4"
            >
              <div>
                <label htmlFor="login-email" className="block text-sm font-semibold text-ink-2 mb-2">
                  Correo electrónico
                </label>

                <Input
                  id="login-email"
                  autoComplete="email"
                  type="email"
                  placeholder="tu@email.com"
                  value={loginForm.email}
                  onChange={(e) =>
                    setLoginForm({
                      ...loginForm,
                      email: e.target.value,
                    })
                  }
                  required
                  disabled={
                    loading ||
                    authLoading
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-semibold text-ink-2 mb-2">
                  Contraseña
                </label>

                <div className="relative">
                  <Input
                  id="login-password"
                  autoComplete="current-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="••••••••"
                    value={
                      loginForm.password
                    }
                    onChange={(e) =>
                      setLoginForm({
                        ...loginForm,
                        password:
                          e.target.value,
                      })
                    }
                    required
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="w-full pr-10"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        !showPassword
                      )
                    }
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    disabled={
                      loading ||
                      authLoading
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-center pt-2">
                <Turnstile
                  ref={loginCaptchaRef}
                  siteKey={
                    import.meta.env
                      .VITE_TURNSTILE_SITE_KEY
                  }
                  onSuccess={(token) => {
                    setCaptchaToken(token);
                    setError(null);
                  }}
                  onExpire={() => {
                    setCaptchaToken(null);
                  }}
                  onError={() => {
                    setCaptchaToken(null);

                    setError(
                      "No se ha podido verificar el CAPTCHA. Inténtalo de nuevo."
                    );
                  }}
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
                disabled={
                  loading ||
                  authLoading
                }
              >
                {loading ||
                authLoading
                  ? "Iniciando sesión..."
                  : "Iniciar sesión"}
              </Button>

              <div className="text-center space-y-2 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setMode(
                      "forgot-password"
                    );
                    setCaptchaToken(null);
                  }}
                  className="text-sm text-brand-ink hover:underline"
                  disabled={
                    loading ||
                    authLoading
                  }
                >
                  ¿Has olvidado tu contraseña?
                </button>

                <p className="text-sm text-ink-2">
                  ¿No tienes cuenta?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setCaptchaToken(null);
                      setError(null);
                      setSuccess(null);
                    }}
                    className="text-brand-ink hover:underline font-semibold"
                    disabled={
                      loading ||
                      authLoading
                    }
                  >
                    Regístrate
                  </button>
                </p>
              </div>
            </form>
          )}

          {mode === "register" && (
            <form
              onSubmit={handleRegister}
              className="space-y-4"
            >
              <div>
                <label htmlFor="register-name" className="block text-sm font-semibold text-ink-2 mb-2">
                  Nombre y apellidos
                </label>

                <Input
                  id="register-name"
                  autoComplete="name"
                  type="text"
                  placeholder="Juan Pérez"
                  value={
                    registerForm.nombre
                  }
                  onChange={(e) =>
                    setRegisterForm({
                      ...registerForm,
                      nombre:
                        e.target.value,
                    })
                  }
                  required
                  disabled={
                    loading ||
                    authLoading
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor="register-company" className="block text-sm font-semibold text-ink-2 mb-2">
                  Empresa (opcional)
                </label>

                <Input
                  id="register-company"
                  autoComplete="organization"
                  type="text"
                  placeholder="Mi Empresa S.L."
                  value={
                    registerForm.empresa
                  }
                  onChange={(e) =>
                    setRegisterForm({
                      ...registerForm,
                      empresa:
                        e.target.value,
                    })
                  }
                  disabled={
                    loading ||
                    authLoading
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor="register-email" className="block text-sm font-semibold text-ink-2 mb-2">
                  Correo electrónico
                </label>

                <Input
                  id="register-email"
                  autoComplete="email"
                  type="email"
                  placeholder="tu@email.com"
                  value={
                    registerForm.email
                  }
                  onChange={(e) =>
                    setRegisterForm({
                      ...registerForm,
                      email:
                        e.target.value,
                    })
                  }
                  required
                  disabled={
                    loading ||
                    authLoading
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor="register-password" className="block text-sm font-semibold text-ink-2 mb-2">
                  Contraseña
                </label>

                <div className="relative">
                  <Input
                  id="register-password"
                  autoComplete="new-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="••••••••"
                    value={
                      registerForm.password
                    }
                    onChange={(e) =>
                      setRegisterForm({
                        ...registerForm,
                        password:
                          e.target.value,
                      })
                    }
                    required
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="w-full pr-10"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        !showPassword
                      )
                    }
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    disabled={
                      loading ||
                      authLoading
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <PasswordStrengthIndicator
                  password={
                    registerForm.password
                  }
                />
              </div>

              <div>
                <label htmlFor="register-password-confirm" className="block text-sm font-semibold text-ink-2 mb-2">
                  Confirmar contraseña
                </label>

                <div className="relative">
                  <Input
                  id="register-password-confirm"
                  autoComplete="new-password"
                    type={
                      showConfirmPassword
                        ? "text"
                        : "password"
                    }
                    placeholder="••••••••"
                    value={
                      registerForm.confirmPassword
                    }
                    onChange={(e) =>
                      setRegisterForm({
                        ...registerForm,
                        confirmPassword:
                          e.target.value,
                      })
                    }
                    required
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="w-full pr-10"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(
                        !showConfirmPassword
                      )
                    }
                    aria-label={showConfirmPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showConfirmPassword}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    disabled={
                      loading ||
                      authLoading
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-line-subtle bg-surface-2 p-4 space-y-3">
                <p className="text-sm font-semibold text-ink">
                  Información legal
                </p>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      legalAccepted.terms
                    }
                    onChange={(e) =>
                      setLegalAccepted({
                        ...legalAccepted,
                        terms:
                          e.target.checked,
                      })
                    }
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="mt-1 h-4 w-4 shrink-0"
                  />

                  <span className="text-sm text-ink-2">
  He leído y acepto los{" "}
  <a
    href={LEGAL_LINKS.terms}
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-brand-ink hover:underline"
  >
    Términos de uso de MODIRA
  </a>
  .
</span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      legalAccepted.privacy
                    }
                    onChange={(e) =>
                      setLegalAccepted({
                        ...legalAccepted,
                        privacy:
                          e.target.checked,
                      })
                    }
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="mt-1 h-4 w-4 shrink-0"
                  />

                  <span className="text-sm text-ink-2">
  He leído la{" "}
  <a
    href={LEGAL_LINKS.privacy}
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-brand-ink hover:underline"
  >
    Información de Privacidad
  </a>{" "}
  y he sido informado/a sobre el tratamiento de mis datos personales.
</span>
                </label>
<label className="flex items-start gap-3 cursor-pointer">
  <input
    type="checkbox"
    checked={ageConfirmed}
    onChange={(e) =>
      setAgeConfirmed(e.target.checked)
    }
    disabled={loading || authLoading}
    className="mt-1 h-4 w-4 shrink-0"
  />

  <span className="text-sm text-ink-2">
    Declaro que soy mayor de edad.
  </span>
</label>
                {/* Indicación, no error: el botón sigue deshabilitado hasta marcar las tres casillas. */}
                {!(legalAccepted.terms && legalAccepted.privacy && ageConfirmed) ? (
                  <p className="text-xs text-ink-muted" id="register-legal-hint">
                    Marca las tres casillas para poder registrarte.
                  </p>
                ) : null}
              </div>
<div className="flex justify-center pt-2">
  <Turnstile
    siteKey={
      import.meta.env
        .VITE_TURNSTILE_SITE_KEY
    }
    onSuccess={(token) => {
      setCaptchaToken(token);
      setError(null);
    }}
    onExpire={() => {
      setCaptchaToken(null);
    }}
    onError={() => {
      setCaptchaToken(null);

      setError(
        "No se ha podido verificar el CAPTCHA. Inténtalo de nuevo."
      );
    }}
  />
</div>
              <Button
                type="submit"
                className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
                disabled={
                  loading ||
                  authLoading ||
                  !legalComplete||
  !ageConfirmed
                }
              >
                {loading ||
                authLoading
                  ? "Registrando..."
                  : "Registrarse"}
              </Button>

              <p className="text-center text-sm text-ink-2 pt-4">
                ¿Ya tienes cuenta?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setCaptchaToken(null);
                    setError(null);
                    setSuccess(null);
                  }}
                  className="text-brand-ink hover:underline font-semibold"
                  disabled={
                    loading ||
                    authLoading
                  }
                >
                  Inicia sesión
                </button>
              </p>
            </form>
          )}

          {mode === "complete-legal" && (
            <form
              onSubmit={handleCompleteLegal}
              className="space-y-4"
            >
              <p className="text-sm text-ink-2">
                Has confirmado tu correo electrónico. Para activar tu cuenta debes completar los requisitos legales.
              </p>

              <div className="rounded-lg border border-line-subtle bg-surface-2 p-4 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      legalAccepted.terms
                    }
                    onChange={(e) =>
                      setLegalAccepted({
                        ...legalAccepted,
                        terms:
                          e.target.checked,
                      })
                    }
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="mt-1 h-4 w-4"
                  />

                  <span className="text-sm text-ink-2">
  He leído y acepto los{" "}
  <a
    href={LEGAL_LINKS.terms}
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-brand-ink hover:underline"
  >
    Términos de uso de MODIRA
  </a>
  .
</span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      legalAccepted.privacy
                    }
                    onChange={(e) =>
                      setLegalAccepted({
                        ...legalAccepted,
                        privacy:
                          e.target.checked,
                      })
                    }
                    disabled={
                      loading ||
                      authLoading
                    }
                    className="mt-1 h-4 w-4"
                  />

                  <span className="text-sm text-ink-2">
  He leído la{" "}
  <a
    href={LEGAL_LINKS.privacy}
    target="_blank"
    rel="noopener noreferrer"
    className="font-semibold text-brand-ink hover:underline"
  >
    Información de Privacidad
  </a>{" "}
  y he sido informado/a sobre el tratamiento de mis datos personales.
</span>
                </label>
              </div>

              {!legalComplete ? (
                <p className="text-sm text-ink-2" id="complete-legal-hint" role="status">
                  {!legalAccepted.terms && !legalAccepted.privacy
                    ? "Para continuar, marca las dos casillas: los Términos de uso y la Información de Privacidad."
                    : !legalAccepted.terms
                    ? "Falta marcar la casilla de los Términos de uso."
                    : "Falta marcar la casilla de la Información de Privacidad."}
                </p>
              ) : null}

              <p className="text-xs text-ink-muted">
                Ya declaraste que eres mayor de edad al crear la cuenta; no hace falta repetirlo.
              </p>

              <Button
                type="submit"
                className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
                // La mayoría de edad ya se declaró (y quedó registrada en age_declarations) al crear
                // la cuenta: handle_new_user rechaza el alta sin ella. Aquí no hay casilla de edad,
                // así que exigirla dejaba el botón desactivado para siempre.
                disabled={
                  loading ||
                  authLoading ||
                  !legalComplete
                }
                aria-describedby={!legalComplete ? "complete-legal-hint" : undefined}
              >
                {loading ||
                authLoading
                  ? "Activando cuenta..."
                  : "Completar registro"}
              </Button>

              <p className="text-xs text-ink-muted text-center">
                Al completar este paso se registrarán en MODIRA las versiones vigentes de los documentos legales correspondientes.
              </p>
            </form>
          )}

          {mode === "forgot-password" && (
            <form
              onSubmit={handleForgotPassword}
              className="space-y-4"
            >
              <div>
                <label htmlFor="forgot-email" className="block text-sm font-semibold text-ink-2 mb-2">
                  Correo electrónico
                </label>

                <Input
                  id="forgot-email"
                  autoComplete="email"
                  type="email"
                  placeholder="tu@email.com"
                  value={
                    forgotForm.email
                  }
                  onChange={(e) =>
                    setForgotForm({
                      email:
                        e.target.value,
                    })
                  }
                  required
                  disabled={
                    loading ||
                    authLoading
                  }
                  className="w-full"
                />
              </div>

              <div className="flex justify-center pt-2">
                <Turnstile
                  siteKey={
                    import.meta.env
                      .VITE_TURNSTILE_SITE_KEY
                  }
                  onSuccess={(token) => {
                    setCaptchaToken(token);
                    setError(null);
                  }}
                  onExpire={() => {
                    setCaptchaToken(null);
                  }}
                  onError={() => {
                    setCaptchaToken(null);

                    setError(
                      "No se ha podido verificar el CAPTCHA. Inténtalo de nuevo."
                    );
                  }}
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
                disabled={
                  loading ||
                  authLoading
                }
              >
                {loading ||
                authLoading
                  ? "Enviando..."
                  : "Enviar enlace de recuperación"}
              </Button>

              <p className="text-center text-sm text-ink-2 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setCaptchaToken(null);
                  }}
                  className="text-brand-ink hover:underline font-semibold"
                  disabled={
                    loading ||
                    authLoading
                  }
                >
                  Volver a iniciar sesión
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}