import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AuthLayout } from "@/components/modira/AuthLayout";
import { Input } from "@/components/ui/input";
import { useLocation } from "wouter";
import { AlertCircle, CheckCircle, Eye, EyeOff } from "lucide-react";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";

export default function ResetPassword() {
  const [, setLocation] = useLocation();

  const {
    updatePassword,
    signOut,
    isRecoverySession,
    loading: authLoading,
  } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [validToken, setValidToken] = useState(false);
  const [checkingToken, setCheckingToken] = useState(true);

  const [form, setForm] = useState({
    password: "",
    confirmPassword: "",
  });

  // Check if user has a valid recovery session
  useEffect(() => {
    const checkRecoverySession = () => {
      try {
        // Supabase puede devolver los errores del enlace
        // directamente en el hash de la URL.
        const hashParams = new URLSearchParams(
          window.location.hash.replace(/^#/, "")
        );

        const errorCode = hashParams.get("error_code");
        const error = hashParams.get("error");

        // Si el enlace ha expirado o ha sido rechazado,
        // NO debemos permitir el cambio de contraseña.
        if (
          error === "access_denied" ||
          errorCode === "otp_expired"
        ) {
          setValidToken(false);
          setError(
            "El enlace de recuperación es inválido o ha expirado. Por favor solicita uno nuevo."
          );
          setCheckingToken(false);
          return;
        }

        // Una sesión normal NO es suficiente.
        // Solo aceptamos una sesión creada mediante
        // el flujo de recuperación de contraseña.
        if (!isRecoverySession) {
          setValidToken(false);
          setError(
            "El enlace de recuperación es inválido o ha expirado. Por favor solicita uno nuevo."
          );
          setCheckingToken(false);
          return;
        }

        // La sesión de recuperación es válida.
        setValidToken(true);
        setError(null);
        setCheckingToken(false);
      } catch (err) {
        console.error("[Auth] Error checking recovery session:", err);
        setValidToken(false);
        setError("Error al verificar el enlace de recuperación.");
        setCheckingToken(false);
      }
    };

    checkRecoverySession();
  }, [isRecoverySession]);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const password = form.password;

    // ============================================================
    // PASSWORD VALIDATION
    // Debe coincidir con los requisitos configurados en Supabase.
    // ============================================================

    if (password.length < 10) {
      setError("La contraseña debe tener al menos 10 caracteres");
      return;
    }

    if (!/[A-Z]/.test(password)) {
      setError("La contraseña debe contener al menos una mayúscula");
      return;
    }

    if (!/[a-z]/.test(password)) {
      setError("La contraseña debe contener al menos una minúscula");
      return;
    }

    if (!/[0-9]/.test(password)) {
      setError("La contraseña debe contener al menos un número");
      return;
    }

    // Se considera carácter especial cualquier carácter
    // que no sea una letra o un número.
    if (!/[^A-Za-z0-9]/.test(password)) {
      setError("La contraseña debe contener al menos un carácter especial");
      return;
    }

    if (password !== form.confirmPassword) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setLoading(true);

    try {
      const result = await updatePassword(password);

      if (!result.success) {
        setError(
          result.error || "Error al actualizar la contraseña"
        );
        return;
      }

      setSuccess("¡Contraseña actualizada exitosamente!");

      setTimeout(async () => {
        await signOut();
        setLocation("/auth");
      }, 2000);
    } catch (err: any) {
      setError(
        err.message || "Error al actualizar la contraseña"
      );
    } finally {
      setLoading(false);
    }
  };

  if (checkingToken) {
    return (
      <AuthLayout audience="client">
      <div className="rounded-[10px] border border-line-subtle bg-surface">
          <div className="p-6 text-center sm:p-8">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-brand"></div>

            <p className="mt-4 text-ink-2">
              Verificando enlace...
            </p>
          </div>
        </div>
    </AuthLayout>
    );
  }

  if (!validToken) {
    return (
      <AuthLayout audience="client">
      <div className="rounded-[10px] border border-line-subtle bg-surface">
          <div className="p-6 sm:p-8">
            <div className="mb-6 p-4 bg-danger-bg border-l-4 border-danger rounded">
              <div className="flex gap-3">
                <AlertCircle className="h-5 w-5 text-danger flex-shrink-0 mt-0.5" />

                <p className="text-sm text-danger">
                  {error}
                </p>
              </div>
            </div>

            <Button
              onClick={() => setLocation("/auth")}
              className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
            >
              Volver a iniciar sesión
            </Button>
          </div>
        </div>
    </AuthLayout>
    );
  }

  return (
    <AuthLayout audience="client">
      <div className="rounded-[10px] border border-line-subtle bg-surface">
        <div className="p-6 sm:p-8">

          {/* Header */}
          <div className="mb-8 text-center">
            <h1 className="m-h1 mb-1 text-ink">Nueva contraseña</h1>

            <p className="text-ink-2">
              Establece una nueva contraseña
            </p>
          </div>

          {/* Error Alert */}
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

          {/* Success Alert */}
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

          {/* Reset Password Form */}
          <form
            onSubmit={handleResetPassword}
            className="space-y-4"
          >

            {/* New Password */}
            <div>
              <label className="block text-sm font-semibold text-ink-2 mb-2">
                Nueva contraseña
              </label>

              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      password: e.target.value,
                    })
                  }
                  required
                  disabled={loading || authLoading}
                  className="w-full pr-10"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-2"
                  disabled={loading || authLoading}
                  aria-label={
                    showPassword
                      ? "Ocultar contraseña"
                      : "Mostrar contraseña"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Password requirements / strength indicator */}
              <PasswordStrengthIndicator
                password={form.password}
              />
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-sm font-semibold text-ink-2 mb-2">
                Confirmar contraseña
              </label>

              <div className="relative">
                <Input
                  type={
                    showConfirmPassword
                      ? "text"
                      : "password"
                  }
                  placeholder="••••••••"
                  value={form.confirmPassword}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      confirmPassword: e.target.value,
                    })
                  }
                  required
                  disabled={loading || authLoading}
                  className="w-full pr-10"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(
                      !showConfirmPassword
                    )
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-2"
                  disabled={loading || authLoading}
                  aria-label={
                    showConfirmPassword
                      ? "Ocultar confirmación de contraseña"
                      : "Mostrar confirmación de contraseña"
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

            {/* Submit */}
            <Button
              type="submit"
              className="w-full bg-brand hover:bg-brand-hover/90 text-on-brand font-semibold py-2"
              disabled={loading || authLoading}
            >
              {loading || authLoading
                ? "Actualizando contraseña..."
                : "Actualizar contraseña"}
            </Button>

            {/* Back to login */}
            <p className="text-center text-sm text-ink-2 pt-4">
              <button
                type="button"
                onClick={() => setLocation("/auth")}
                className="text-brand-ink hover:underline font-semibold"
                disabled={loading || authLoading}
              >
                Volver a iniciar sesión
              </button>
            </p>
          </form>
        </div>
      </div>
    </AuthLayout>
  );
}