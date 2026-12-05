import { useEffect, useId, useState } from "react";
import { ChevronDown, ExternalLink, FileText } from "lucide-react";
import { supabase } from "@/lib/supabase";

/**
 * Aceptación de un documento legal con su texto completo a la vista.
 *
 * Lee la versión vigente de public.legal_documents (la misma que publica la
 * web y la que registra el servidor). La casilla solo se habilita después de
 * abrir el texto completo, y `onChange` entrega el hash de la versión que se
 * ha mostrado: el servidor rechaza la aceptación si ya no es la vigente.
 */
export type LegalDocType =
  | "contract_terms"
  | "data_processing_agreement"
  | "maintenance_contract_terms"
  | "maintenance_specific_conditions";

export type LegalDoc = {
  document_type: LegalDocType;
  title: string;
  version: string;
  content: string;
  content_hash: string;
};

const docCache = new Map<LegalDocType, Promise<LegalDoc | null>>();

export function loadCurrentLegalDoc(type: LegalDocType): Promise<LegalDoc | null> {
  const cached = docCache.get(type);
  if (cached) return cached;
  const promise = (async () => {
    const { data, error } = await supabase
      .from("legal_documents")
      .select("document_type, title, version, content, content_hash")
      .eq("document_type", type)
      .eq("is_current", true)
      .maybeSingle();
    if (error || !data) {
      docCache.delete(type);
      return null;
    }
    return data as LegalDoc;
  })();
  docCache.set(type, promise);
  return promise;
}

/** Texto plano con marcas mínimas (##, ###, -, |) como en la web. */
function LegalText({ content }: { content: string }) {
  const lines = content.replace(/\r/g, "").split("\n");
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      out.push(
        <ul key={`ul-${out.length}`} className="ml-4 list-disc space-y-1">
          {list.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("# ")) {
      flush();
      return;
    }
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      return;
    }
    flush();
    if (line.startsWith("## ")) {
      out.push(
        <h4 key={index} className="pt-2 text-[13px] font-semibold text-ink">
          {line.slice(3)}
        </h4>,
      );
    } else if (line.startsWith("### ")) {
      out.push(
        <h5 key={index} className="text-[12px] font-semibold text-ink-2">
          {line.slice(4)}
        </h5>,
      );
    } else if (line.startsWith("|")) {
      if (/^\|[\s|:-]+\|$/.test(line)) return;
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      out.push(
        <p key={index} className="border-b border-line-subtle py-1">
          {cells.join(" · ")}
        </p>,
      );
    } else {
      out.push(<p key={index}>{line}</p>);
    }
  });
  flush();
  return <div className="space-y-2 text-[12px] leading-5 text-ink-2">{out}</div>;
}

export function LegalDocumentConsent({
  type,
  label,
  webUrl,
  checked,
  disabled = false,
  onChange,
}: {
  type: LegalDocType;
  /** Texto de la casilla. El título y la versión se añaden solos. */
  label: string;
  webUrl?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (accepted: boolean, doc: LegalDoc | null) => void;
}) {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const regionId = useId();
  const checkboxId = useId();

  useEffect(() => {
    let cancelled = false;
    void loadCurrentLegalDoc(type).then((loaded) => {
      if (cancelled) return;
      setDoc(loaded);
      setStatus(loaded ? "ready" : "error");
    });
    return () => {
      cancelled = true;
    };
  }, [type]);

  // Si la casilla se desmarca desde fuera (nueva apertura del modal), no se
  // exige volver a abrir el texto en la misma sesión de lectura.
  const canCheck = status === "ready" && read && !disabled;

  return (
    <div className="rounded-xl border border-line-subtle bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <p className="flex min-w-0 items-center gap-2 text-[12px] font-semibold text-ink">
          <FileText className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className="min-w-0">
            {doc?.title ?? "Cargando documento…"}
            {doc?.version ? <span className="ml-1 font-normal text-ink-muted">· versión {doc.version}</span> : null}
          </span>
        </p>
        <div className="flex items-center gap-3">
          {webUrl ? (
            <a
              href={webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-ink-muted underline-offset-2 hover:underline"
            >
              Web
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          ) : null}
          <button
            type="button"
            disabled={status !== "ready"}
            aria-expanded={open}
            aria-controls={regionId}
            onClick={() => {
              setOpen((v) => !v);
              setRead(true);
            }}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-brand-ink hover:bg-surface-2 disabled:opacity-50"
          >
            {open ? "Ocultar texto" : "Leer el texto completo"}
            <ChevronDown className={["h-3.5 w-3.5 transition-transform", open ? "rotate-180" : ""].join(" ")} aria-hidden="true" />
          </button>
        </div>
      </div>

      {status === "error" ? (
        <p role="alert" className="border-t border-line-subtle px-3 py-2 text-[12px] text-danger">
          No se ha podido cargar el documento vigente. Sin él no se puede contratar; recarga la página o escríbenos.
        </p>
      ) : null}

      {open && doc ? (
        <div
          id={regionId}
          role="region"
          aria-label={`Texto completo: ${doc.title}`}
          tabIndex={0}
          className="max-h-72 overflow-y-auto border-t border-line-subtle px-3 py-3"
        >
          <LegalText content={doc.content} />
        </div>
      ) : null}

      <div className="flex items-start gap-3 border-t border-line-subtle px-3 py-2.5">
        <input
          id={checkboxId}
          type="checkbox"
          checked={checked}
          disabled={!canCheck}
          onChange={(e) => onChange(e.target.checked, doc)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand-ink disabled:cursor-not-allowed"
        />
        <label htmlFor={checkboxId} className={["text-[12px] leading-5", canCheck ? "cursor-pointer text-ink-2" : "text-ink-muted"].join(" ")}>
          {label}
          {!read && status === "ready" ? <span className="block text-ink-muted">Abre el texto completo para poder marcar la casilla.</span> : null}
        </label>
      </div>
    </div>
  );
}
