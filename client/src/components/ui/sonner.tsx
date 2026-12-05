import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "@/contexts/ThemeContext";

/**
 * Notificaciones flotantes (toast) con el tema de Modira.
 * Abajo a la derecha, superficie elevada, borde semántico y sombra lg.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "!rounded-xl !border !shadow-none !font-[var(--font-ui)]",
          title: "!text-[13px] !leading-[18px] !font-semibold",
          description: "!text-[12px] !leading-[17px] !text-ink-2",
        },
      }}
      style={
        {
          "--normal-bg": "var(--m-elevated)",
          "--normal-text": "var(--m-ink)",
          "--normal-border": "var(--m-line-subtle)",
          "--success-bg": "var(--m-elevated)",
          "--success-text": "var(--m-success)",
          "--success-border": "var(--m-success-line)",
          "--error-bg": "var(--m-elevated)",
          "--error-text": "var(--m-danger)",
          "--error-border": "var(--m-danger-line)",
          "--warning-bg": "var(--m-elevated)",
          "--warning-text": "var(--m-warning)",
          "--warning-border": "var(--m-warning-line)",
          "--info-bg": "var(--m-elevated)",
          "--info-text": "var(--m-brand-ink)",
          "--info-border": "var(--m-brand-line)",
          zIndex: 1080,
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
