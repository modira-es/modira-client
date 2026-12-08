import { StatCard } from "@/components/modira/PageKit";
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import ClientFloatingActions from "@/components/ClientFloatingActions";
import {
  AlertCircle,
  BriefcaseBusiness,
  CircleHelp,
  Download,
  ExternalLink,
  FileText,
  Home,
  Loader2,
  LogOut,
  Menu,
  Receipt,
  Search,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";

type DocumentCategory = "all" | "project" | "quotation" | "invoice";

type Project = {
  id: string;
  nombre: string;
  user_id: string;
  company_id: string | null;
  estado: string;
};

type ProjectDocumentRow = {
  id: string;
  project_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

type QuotationRow = {
  id: string;
  company_id: string | null;
  project_id: string | null;
  client_id: string | null;
  numero_presupuesto: string | null;
  titulo: string | null;
  descripcion_detallada: string | null;
  estado: string;
  fecha_emision: string | null;
  fecha_validez: string | null;
  document_path: string | null;
  quotation_version: number | null;
  created_at: string;
  updated_at: string;
};

type InvoiceRow = {
  id: string;
  company_id: string | null;
  project_id: string | null;
  quotation_id: string | null;
  numero_factura: string;
  fecha_emision: string | null;
  fecha_vencimiento: string | null;
  descripcion: string | null;
  estado: string;
  document_path: string | null;
  created_at: string;
  updated_at: string;
};

type MaintenanceInvoiceRow = {
  id: string;
  company_id: string;
  maintenance_contract_id: string | null;
  invoice_kind?: "maintenance" | "hosting" | null;
  serie: string | null;
  numero: number | string | null;
  descripcion: string | null;
  estado: string;
  fecha_emision: string | null;
  fecha_vencimiento: string | null;
  periodo_inicio: string | null;
  periodo_fin: string | null;
  document_path: string | null;
  document_mime_type: string | null;
  document_file_size: number | null;
  document_uploaded_at: string | null;
  document_uploaded_by: string | null;
  stripe_pdf_storage_path: string | null;
  pdf_storage_path: string | null;
  electronic_document_storage_path: string | null;
  created_at: string;
  updated_at: string;
};

type DocumentItem = {
  id: string;
  category: Exclude<DocumentCategory, "all">;
  fileName: string;
  storagePath: string;
  bucket: "project-documents" | "quotations" | "invoices" | "maintenance-invoices";
  mimeType: string;
  fileSize: number | null;
  reference: string;
  projectName: string | null;
  projectId: string | null;
  status: string | null;
  date: string;
  dateLabel: string;
  description: string | null;
  version: number | null;
  sourceLabel: string;
  isAuxiliary: boolean;
};

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const compactDateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
});


const normalize = (value: string | null | undefined) =>
  String(value || "").trim().toLowerCase();

const statusLabel = (value: string | null | undefined) => {
  const normalized = normalize(value);
  if (normalized === "pendiente" || normalized === "pending") return "Pendiente";
  if (normalized === "aceptado" || normalized === "accepted") return "Aceptado";
  if (normalized === "rechazado" || normalized === "rejected") return "Rechazado";
  if (normalized === "pagada" || normalized === "paid") return "Pagada";
  if (normalized === "vencida" || normalized === "overdue") return "Vencida";
  if (normalized === "cancelada" || normalized === "cancelled") return "Cancelada";
  if (normalized === "borrador" || normalized === "draft") return "Borrador";
  return value || "Sin estado";
};

const statusClasses = (value: string | null | undefined) => {
  switch (normalize(value)) {
    case "aceptado":
    case "accepted":
    case "pagada":
    case "paid":
      return "border-success-line bg-success-bg text-success";
    case "rechazado":
    case "rejected":
    case "cancelada":
    case "cancelled":
      return "border-danger-line bg-danger-bg text-danger";
    case "vencida":
    case "overdue":
      return "border-warning-line bg-warning-bg text-warning";
    default:
      return "border-line-subtle bg-surface-3 text-ink-2";
  }
};

const categoryLabel = (category: DocumentItem["category"]) => {
  if (category === "project") return "Proyecto";
  if (category === "quotation") return "Presupuesto";
  return "Factura";
};

const categoryClasses = (_category: Exclude<DocumentCategory, "all">) =>
  "border-line-subtle bg-surface-2 text-ink-2";

const getDocumentDate = (item: DocumentItem) =>
  new Date(item.date || 0).getTime();

/*
 * La navegación del área de cliente vive ahora en el armazón compartido
 * (components/ClientShell.tsx, montado por ClientRoute) como barra
 * superior. Este componente se mantiene como no-op para no alterar el
 * resto de la página; los destinos (incluidos #perfil y #ayuda) siguen
 * disponibles desde la barra superior y el menú de cuenta.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ClientAreaSidebar = (_props: {
  isOpen: boolean;
  onToggle: () => void;
  location: string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}) => null;

const DocumentStatCard = ({
  label,
  value,
  detail,
  icon,
  lead,
}: {
  label: string;
  value: number;
  detail: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  active: boolean;
  lead?: boolean;
}) => <StatCard item={{ label, value, detail, icon, lead }} />;

const categoryIconClasses = (category: DocumentItem["category"]) => {
  if (category === "quotation") return "bg-plum-bg text-plum";
  if (category === "invoice") return "bg-surface-3 text-brand-ink";
  return "bg-surface-3 text-ink-2";
};

/** «application/pdf» → «PDF»; lo que no se reconoce, en mayúsculas cortas. */
const formatLabel = (mimeType: string | null | undefined) => {
  const value = (mimeType || "application/pdf").toLowerCase();
  if (value.includes("pdf")) return "PDF";
  if (value.includes("xml")) return "XML";
  if (value.includes("spreadsheet") || value.includes("excel")) return "Excel";
  if (value.includes("word")) return "Word";
  if (value.startsWith("image/")) return value.slice(6).toUpperCase();
  return value.split("/").pop()?.toUpperCase() || "Archivo";
};

const DocumentPreview = ({
  document,
  onOpen,
  onDownload,
}: {
  document: DocumentItem;
  onOpen: (document: DocumentItem) => void;
  onDownload: (document: DocumentItem) => void;
}) => {
  const meta = [
    `${document.dateLabel} ${formatCompactDate(document.date)}`,
    formatLabel(document.mimeType),
    document.fileSize !== null ? formatFileSize(document.fileSize) : null,
    document.version !== null ? `Versión ${document.version}` : null,
  ].filter(Boolean);

  return (
    <article className="group border-b border-line-subtle px-4 py-4 transition-colors last:border-b-0 hover:bg-surface-2 sm:px-5">
      <div className="flex items-start gap-3 sm:items-center sm:gap-4">
        <div
          aria-hidden="true"
          className={[
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            categoryIconClasses(document.category),
          ].join(" ")}
        >
          <FileText className="h-4 w-4" strokeWidth={1.7} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <h3
              className="min-w-0 max-w-full truncate text-[14px] font-semibold text-ink"
              title={document.fileName}
            >
              {document.fileName}
            </h3>

            <span
              className={[
                "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 m-mono",
                categoryClasses(document.category),
              ].join(" ")}
            >
              {categoryLabel(document.category)}
            </span>

            {document.isAuxiliary && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-line-subtle bg-surface-2 px-2 py-0.5 m-mono text-ink-muted">
                Auxiliar
              </span>
            )}

            {document.status && (
              <span
                className={[
                  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                  statusClasses(document.status),
                ].join(" ")}
              >
                {statusLabel(document.status)}
              </span>
            )}
          </div>

          <p className="mt-1 text-[12px] text-ink-muted [overflow-wrap:anywhere]">
            {document.reference}
            {document.projectName ? ` · ${document.projectName}` : ""}
          </p>

          <p className="mt-1 text-[12px] text-ink-2">{meta.join(" · ")}</p>

          {document.description && (
            <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-ink-muted">
              {document.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => onOpen(document)}
            aria-label={`Ver ${document.fileName}`}
            title="Ver documento"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
          >
            <ExternalLink className="h-4 w-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => onDownload(document)}
            aria-label={`Descargar ${document.fileName}`}
            title="Descargar documento"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
          >
            <Download className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>
      </div>
    </article>
  );
};

function formatCompactDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatFileSize(bytes: number | null | undefined) {
  if (bytes == null || Number.isNaN(Number(bytes))) return "—";

  const size = Number(bytes);

  if (size < 1024) return `${size} B`;

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export default function ClientDocuments() {
  const { user, signOut, loading: authLoading } = useAuth();
  const [location, setLocation] = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectDocuments, setProjectDocuments] = useState<ProjectDocumentRow[]>([]);
  const [quotations, setQuotations] = useState<QuotationRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [maintenanceInvoices, setMaintenanceInvoices] = useState<MaintenanceInvoiceRow[]>([]);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] =
    useState<DocumentCategory>("all");

  const handleLogout = async () => {
    const result = await signOut();
    if (result.success) setLocation("/");
  };

  const navigate = (path: string) => {
    if (path.startsWith("#")) {
      if (location === "/area-cliente") {
        document.querySelector(path)?.scrollIntoView({ behavior: "smooth" });
      } else {
        setLocation(`/area-cliente${path}`);
      }
    } else {
      setLocation(path);
    }
    setSidebarOpen(false);
  };

  const loadDocuments = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      /*
       * No se confía en filtros del frontend para la autorización.
       *
       * Las cuatro lecturas están protegidas por las RLS existentes:
       * - project_documents -> acceso del cliente a sus proyectos.
       * - quotations -> acceso del cliente mediante la relación contractual
       *   del presupuesto.
       * - invoices -> acceso del cliente según las políticas de facturación.
       * - maintenance_invoices -> acceso por la empresa actual.
       *
       * El frontend solo normaliza y presenta los registros que Supabase
       * devuelve después de aplicar dichas políticas.
       */
      const [
        projectsResult,
        projectDocumentsResult,
        quotationsResult,
        invoicesResult,
        maintenanceInvoicesResult,
      ] = await Promise.all([
        supabase
          .from("projects")
          .select("id,nombre,user_id,company_id,estado")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("project_documents")
          .select(
            "id,project_id,file_name,storage_path,mime_type,file_size,uploaded_by,created_at,updated_at",
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("quotations")
          .select(
            "id,company_id,project_id,client_id,numero_presupuesto,titulo,descripcion_detallada,estado,fecha_emision,fecha_validez,document_path,quotation_version,created_at,updated_at",
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("invoices")
          .select(
            "id,company_id,project_id,quotation_id,numero_factura,fecha_emision,fecha_vencimiento,descripcion,estado,document_path,created_at,updated_at",
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("maintenance_invoices")
          .select(
            "id,company_id,maintenance_contract_id,invoice_kind,serie,numero,descripcion,estado,fecha_emision,fecha_vencimiento,periodo_inicio,periodo_fin,document_path,document_mime_type,document_file_size,document_uploaded_at,document_uploaded_by,stripe_pdf_storage_path,pdf_storage_path,electronic_document_storage_path,created_at,updated_at",
          )
          .order("created_at", { ascending: false }),
      ]);

      if (projectsResult.error) {
        throw projectsResult.error;
      }

      setProjects((projectsResult.data || []) as Project[]);

      if (projectDocumentsResult.error) {
        console.warn(
          "[ClientDocuments] Error cargando documentos de proyectos:",
          projectDocumentsResult.error,
        );
        setProjectDocuments([]);
      } else {
        setProjectDocuments(
          (projectDocumentsResult.data || []) as ProjectDocumentRow[],
        );
      }

      if (quotationsResult.error) {
        console.warn(
          "[ClientDocuments] Error cargando presupuestos:",
          quotationsResult.error,
        );
        setQuotations([]);
      } else {
        setQuotations((quotationsResult.data || []) as QuotationRow[]);
      }

      if (invoicesResult.error) {
        console.warn(
          "[ClientDocuments] Error cargando facturas:",
          invoicesResult.error,
        );
        setInvoices([]);
      } else {
        setInvoices((invoicesResult.data || []) as InvoiceRow[]);
      }

      if (maintenanceInvoicesResult.error) {
        console.warn(
          "[ClientDocuments] Error cargando facturas de mantenimiento:",
          maintenanceInvoicesResult.error,
        );
        setMaintenanceInvoices([]);
      } else {
        setMaintenanceInvoices(
          (maintenanceInvoicesResult.data || []) as MaintenanceInvoiceRow[],
        );
      }

      // Avisar al cliente si alguna categoría no se pudo cargar, en lugar
      // de mostrar silenciosamente una lista incompleta.
      const failedSections = [
        projectDocumentsResult.error ? "documentos de proyecto" : null,
        quotationsResult.error ? "presupuestos" : null,
        invoicesResult.error ? "facturas" : null,
        maintenanceInvoicesResult.error ? "facturas de mantenimiento" : null,
      ].filter((section): section is string => Boolean(section));

      if (failedSections.length > 0) {
        toast.error(
          `No se han podido cargar algunos documentos (${failedSections.join(", ")}). Inténtalo de nuevo más tarde.`,
        );
      }
    } catch (err: any) {
      console.error("[ClientDocuments] Error cargando documentos:", err);
      setError(err?.message || "No se pudieron cargar tus documentos.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      loadDocuments();
    }
  }, [authLoading, loadDocuments]);

  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((project) => map.set(project.id, project));
    return map;
  }, [projects]);

  const documents = useMemo<DocumentItem[]>(() => {
    const result: DocumentItem[] = [];

    for (const document of projectDocuments) {
      const project = projectById.get(document.project_id);

      result.push({
        id: `project-${document.id}`,
        category: "project",
        fileName: document.file_name || "Documento de proyecto.pdf",
        storagePath: document.storage_path,
        bucket: "project-documents",
        mimeType: document.mime_type || "application/pdf",
        fileSize: Number.isFinite(Number(document.file_size))
          ? Number(document.file_size)
          : null,
        reference: `Documento de proyecto`,
        projectName: project?.nombre || "Proyecto",
        projectId: document.project_id,
        status: project?.estado || null,
        date: document.created_at || document.updated_at,
        dateLabel: "Subido",
        description: null,
        version: null,
        sourceLabel: "Documento de proyecto",
        isAuxiliary: false,
      });
    }

    for (const quotation of quotations) {
      if (!quotation.document_path) continue;

      const project = quotation.project_id
        ? projectById.get(quotation.project_id)
        : undefined;

      result.push({
        id: `quotation-${quotation.id}`,
        category: "quotation",
        fileName: `${quotation.numero_presupuesto || quotation.titulo || "Presupuesto"}.pdf`,
        storagePath: quotation.document_path,
        bucket: "quotations",
        mimeType: "application/pdf",
        fileSize: null,
        reference: `Presupuesto · ${quotation.numero_presupuesto || "Sin número"}`,
        projectName: project?.nombre || null,
        projectId: quotation.project_id,
        status: quotation.estado,
        date: quotation.fecha_emision || quotation.updated_at || quotation.created_at,
        dateLabel: quotation.fecha_emision ? "Fecha emisión" : "Actualizado",
        description: quotation.titulo || quotation.descripcion_detallada,
        version: quotation.quotation_version,
        sourceLabel: "Presupuesto",
        isAuxiliary: false,
      });
    }

    for (const invoice of invoices) {
      if (!invoice.document_path) continue;

      const project = invoice.project_id
        ? projectById.get(invoice.project_id)
        : undefined;

      result.push({
        id: `invoice-${invoice.id}`,
        category: "invoice",
        fileName: `${invoice.numero_factura}.pdf`,
        storagePath: invoice.document_path,
        bucket: "invoices",
        mimeType: "application/pdf",
        fileSize: null,
        reference: `Factura · ${invoice.numero_factura}`,
        projectName: project?.nombre || null,
        projectId: invoice.project_id,
        status: invoice.estado,
        date: invoice.fecha_emision || invoice.updated_at || invoice.created_at,
        dateLabel: invoice.fecha_emision ? "Fecha emisión" : "Actualizado",
        description: invoice.descripcion,
        version: null,
        sourceLabel: "Factura",
        isAuxiliary: false,
      });
    }

    for (const invoice of maintenanceInvoices) {
      // 242: las cuotas de hosting comparten tabla con el mantenimiento (serie H/HR).
      const kindLabel = invoice.invoice_kind === "hosting" ? "hosting" : "mantenimiento";
      const referenceNumber =
        [invoice.serie, invoice.numero]
          .filter((part) => part !== null && part !== undefined && part !== "")
          .join("-") || `Factura de ${kindLabel}`;

      const maintenancePaths = [
        {
          path: invoice.document_path,
          label: `Factura de ${kindLabel}`,
          auxiliary: false,
        },
        {
          path: invoice.electronic_document_storage_path,
          label: "Documento electrónico",
          auxiliary: true,
        },
        {
          path: invoice.stripe_pdf_storage_path,
          label: "PDF Stripe",
          auxiliary: true,
        },
        {
          path: invoice.pdf_storage_path,
          label: "PDF auxiliar",
          auxiliary: true,
        },
      ].filter(
        (
          item,
        ): item is {
          path: string;
          label: string;
          auxiliary: boolean;
        } => Boolean(item.path),
      );

      const uniquePaths = new Set<string>();

      for (const item of maintenancePaths) {
        if (uniquePaths.has(item.path)) continue;
        uniquePaths.add(item.path);

        result.push({
          id: `maintenance-invoice-${invoice.id}-${item.path}`,
          category: "invoice",
          fileName: `${referenceNumber}${item.auxiliary ? ` · ${item.label}` : ""}.pdf`,
          storagePath: item.path,
          bucket: "maintenance-invoices",
          mimeType: invoice.document_mime_type || "application/pdf",
          fileSize: invoice.document_file_size ?? null,
          reference: `Factura ${kindLabel} · ${referenceNumber}`,
          projectName: null,
          projectId: null,
          status: invoice.estado,
          date:
            invoice.document_uploaded_at ||
            invoice.fecha_emision ||
            invoice.updated_at ||
            invoice.created_at,
          dateLabel: invoice.document_uploaded_at
            ? "Subido"
            : invoice.fecha_emision
              ? "Fecha emisión"
              : "Actualizado",
          description: invoice.descripcion,
          version: null,
            sourceLabel: item.label,
          isAuxiliary: item.auxiliary,
        });
      }
    }

    return result.sort((a, b) => getDocumentDate(b) - getDocumentDate(a));
  }, [projectDocuments, quotations, invoices, maintenanceInvoices, projectById]);

  const counts = useMemo(
    () => ({
      all: documents.length,
      project: documents.filter((document) => document.category === "project").length,
      quotation: documents.filter((document) => document.category === "quotation").length,
      invoice: documents.filter((document) => document.category === "invoice").length,
    }),
    [documents],
  );

  const filteredDocuments = useMemo(() => {
    const query = normalize(search);

    return documents.filter((document) => {
      const matchesCategory =
        categoryFilter === "all" || document.category === categoryFilter;

      const searchable = [
        document.fileName,
        document.reference,
        document.projectName,
        document.description,
        document.sourceLabel,
      ]
        .filter(Boolean)
        .join(" ");

      return matchesCategory && (!query || normalize(searchable).includes(query));
    });
  }, [documents, categoryFilter, search]);

  const handleOpenDocument = useCallback(async (document: DocumentItem) => {
    try {
      const { data, error: signedUrlError } = await supabase.storage
        .from(document.bucket)
        .createSignedUrl(document.storagePath, 120);

      if (signedUrlError || !data?.signedUrl) {
        throw signedUrlError || new Error("No se ha podido generar el enlace.");
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error("[ClientDocuments] Error abriendo documento:", err);
      toast.error("No se ha podido abrir el documento.");
    }
  }, []);

  const handleDownloadDocument = useCallback(async (document: DocumentItem) => {
    try {
      const { data, error: signedUrlError } = await supabase.storage
        .from(document.bucket)
        .createSignedUrl(document.storagePath, 120, { download: true });

      if (signedUrlError || !data?.signedUrl) {
        throw signedUrlError || new Error("No se ha podido generar el enlace de descarga.");
      }

      const anchor = window.document.createElement("a");
      anchor.href = data.signedUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.click();
    } catch (err) {
      console.error("[ClientDocuments] Error descargando documento:", err);
      toast.error("No se ha podido descargar el documento.");
    }
  }, []);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-7 w-7 animate-spin text-brand-ink" />
      </div>
    );
  }

  if (!user) return null;

  const categoryFilters: Array<{
    id: DocumentCategory;
    label: string;
  }> = [
    { id: "all", label: "Todos" },
    { id: "project", label: "Proyectos" },
    { id: "quotation", label: "Presupuestos" },
    { id: "invoice", label: "Facturas" },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <ClientAreaSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((value) => !value)}
        location={location}
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      <div
        className={[
          "",
          "[scrollbar-gutter:stable]",
        ].join(" ")}
      >
        {/* Calendario y notificaciones: ahora en la barra superior (ClientShell) */}

        <div className="m-page mx-auto w-full max-w-[1320px] px-4 pb-10 pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-16 lg:pt-10">
          <section className="mb-6 sm:mb-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="mb-1 m-mono text-ink-muted">
                  Área de Cliente
                </p>
                <h1 className="m-page-title">
                  Mis documentos
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                  Consulta, visualiza y descarga todos los documentos disponibles asociados a tu cuenta.
                </p>
              </div>
            </div>
          </section>

          <section className="m-reveal mb-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <DocumentStatCard
              label="Total de documentos"
              lead
              value={counts.all}
              detail={counts.all === 1 ? "Documento disponible" : "Documentos disponibles"}
              icon={FileText}
              active={counts.all > 0}
            />
            <DocumentStatCard
              label="Proyectos"
              value={counts.project}
              detail={counts.project === 1 ? "Documento de proyecto" : "Documentos de proyectos"}
              icon={BriefcaseBusiness}
              active={counts.project > 0}
            />
            <DocumentStatCard
              label="Presupuestos"
              value={counts.quotation}
              detail={counts.quotation === 1 ? "Documento de presupuesto" : "Documentos de presupuestos"}
              icon={FileText}
              active={counts.quotation > 0}
            />
            <DocumentStatCard
              label="Facturas"
              value={counts.invoice}
              detail={counts.invoice === 1 ? "Documento de factura" : "Documentos de facturas"}
              icon={Receipt}
              active={counts.invoice > 0}
            />
          </section>

          <section>
            <div className="mb-5 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="mb-1 m-mono text-ink-muted">
                  Archivo documental
                </p>
                <h2 className="m-h2 text-ink sm:text-[22px]">
                  Todos tus documentos
                </h2>
              </div>

              <span className="shrink-0 text-xs text-ink-muted">
                {filteredDocuments.length} de {documents.length}
              </span>
            </div>

            <div className="mb-6 rounded-2xl border border-line-subtle bg-surface p-4 sm:p-5">
              <div className="flex h-11 items-center gap-3 rounded-lg border border-line-subtle bg-surface-2 px-3.5 transition-all focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
                <Search
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  strokeWidth={1.7}
                />

                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Buscar documentos"
                  placeholder="Buscar documento por nombre, referencia o proyecto..."
                  className="h-full min-w-0 !border-0 !bg-transparent !p-0 text-[13px] text-ink !shadow-none !outline-none placeholder:text-ink-muted focus:!border-0 focus:!outline-none focus:!ring-0 focus-visible:!border-0 focus-visible:!outline-none focus-visible:!ring-0 focus-visible:ring-offset-0"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
                <span className="mr-1 m-mono text-ink-muted">
                  Tipo
                </span>

                {categoryFilters.map((filter) => {
                  const active = categoryFilter === filter.id;

                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setCategoryFilter(filter.id)}
                      aria-pressed={active}
                      className={[
                        "min-h-9 rounded-full border px-[18px] py-2 text-[12px] font-medium transition-all",
                        active
                          ? "border-brand bg-brand text-on-brand"
                          : "border-line-subtle bg-surface text-ink-2 hover:border-line hover:bg-surface-2 hover:text-brand-ink",
                      ].join(" ")}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
                <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-brand-ink" />
                <p className="text-[12px] text-ink-muted">
                  Cargando documentos...
                </p>
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-8">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                    strokeWidth={1.7}
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      No se pudieron cargar los documentos
                    </p>
                    <p className="mt-1 text-[12px] leading-5 text-ink-muted">
                      {error}
                    </p>
                  </div>
                </div>
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
                <FileText
                  className="mx-auto mb-4 h-7 w-7 text-ink-muted"
                  strokeWidth={1.6}
                />
                <p className="text-[14px] font-semibold text-ink">
                  {documents.length
                    ? "No hay documentos que coincidan"
                    : "Todavía no tienes documentos disponibles"}
                </p>
                <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-ink-muted">
                  {documents.length
                    ? "Prueba con otro nombre, referencia, proyecto o tipo de documento."
                    : "Cuando Modira ponga un documento a tu disposición, aparecerá aquí."}
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line-subtle bg-surface">
                {filteredDocuments.map((document) => (
                  <DocumentPreview
                    key={document.id}
                    document={document}
                    onOpen={handleOpenDocument}
                    onDownload={handleDownloadDocument}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
