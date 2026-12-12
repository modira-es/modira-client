import { LEGAL_LINKS } from "@/lib/legalLinks";
import { LegalDocumentConsent } from "@/components/legal/LegalDocumentConsent";
import { StatGrid } from "@/components/modira/PageKit";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import ClientFloatingActions from "@/components/ClientFloatingActions";
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CircleHelp,
  Clock3,
  Download,
  FileText,
  Home,
  Info,
  Loader2,
  LogOut,
  Menu,
  Receipt,
  Search,
  ShieldCheck,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";

type QuotationStatus = "Pendiente" | "Aceptado" | "Rechazado";
type WorkflowStatus = "presented" | "in_review" | "accepted" | "rejected";

interface QuotationWorkflowState {
  quotation_id: string;
  current_version_id: string | null;
  workflow_status: WorkflowStatus;
  updated_at?: string;
}

interface OfficialQuotationVersion {
  id: string;
  quotation_id: string;
  version_label: string;
  content_snapshot: Record<string, unknown>;
  document_path: string | null;
  document_sha256: string | null;
  is_current: boolean;
  published_at: string;
  client_notified_at: string | null;
  client_response: "Aceptado" | "Rechazado" | null;
  responded_at: string | null;
}

interface QuotationChangeRequest {
  id: string;
  quotation_id: string;
  official_version_id: string;
  request_text: string;
  request_status: "open" | "resolved" | "cancelled";
  requested_at: string;
  resolved_at: string | null;
}

interface Quotation {
  id: string;
  project_id: string | null;
  numero_presupuesto: string;
  titulo: string | null;
  descripcion_detallada: string | null;
  servicios_incluidos: unknown;
  precio_base: number | null;
  iva_porcentaje: number | null;
  precio_total: number | null;
  irpf_aplicado: boolean | null;
  irpf_porcentaje: number | null;
  irpf_importe: number | null;
  estado: QuotationStatus;
  fecha_emision: string | null;
  fecha_validez: string | null;
  notas: string | null;
  document_path: string | null;
  quotation_version: number | null;
  document_sha256: string | null;
  created_at: string;
  updated_at: string;
  workflow_status?: WorkflowStatus;
  workflow_version_label?: string;
  workflow_waiting_for_document?: boolean;
  hosting_tier?: string | null;
  hosting_monthly_price?: number | null;
}

// 241: servicio recurrente que el cliente acepta con el presupuesto (no suma al total).
const QUOTE_HOSTING_LABELS: Record<string, string> = {
  none: "Sin hosting",
  basic: "Hosting Básico",
  professional: "Hosting Profesional",
  advanced: "Hosting Avanzado",
};

interface Project {
  id: string;
  nombre: string;
  user_id: string | null;
}
interface ProjectOwnerProfile {
  id: string;
  nombre: string | null;
}
interface QuotationService {
  descripcion?: string;
  cantidad?: number | string;
  precio?: number | string;
}

interface QuotationAcceptance {
  quotation_id: string;
  accepted_at: string;
  quotation_version: number;
}
interface QuotationSignedDocument {
  id: string;
  quotation_id: string;
  official_version_id: string;
  signed_document_path: string;
  signed_at: string;
}
const QUOTATION_STATUSES: Array<"all" | QuotationStatus> = [
  "all",
  "Pendiente",
  "Aceptado",
  "Rechazado",
];

const euro = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
});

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

const formatCurrency = (value: number | null | undefined) =>
  euro.format(Number(value ?? 0));

const formatDate = (value?: string | null) =>
  value ? dateFormatter.format(new Date(value)) : "Sin fecha";

const formatCompactDate = (value?: string | null) =>
  value ? compactDateFormatter.format(new Date(value)) : "Sin fecha";

const normalize = (value?: string | null) =>
  String(value || "").trim().toLowerCase();

const getQuotationServices = (services: unknown): QuotationService[] => {
  if (Array.isArray(services)) {
    return services.filter(
      (item): item is QuotationService =>
        Boolean(item && typeof item === "object"),
    );
  }

  if (typeof services === "string") {
    try {
      const parsed = JSON.parse(services);

      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is QuotationService =>
            Boolean(item && typeof item === "object"),
        );
      }

      if (parsed && typeof parsed === "object") {
        const nested =
          (parsed as Record<string, unknown>).servicios ??
          (parsed as Record<string, unknown>).services ??
          (parsed as Record<string, unknown>).items;

        if (Array.isArray(nested)) {
          return nested.filter(
            (item): item is QuotationService =>
              Boolean(item && typeof item === "object"),
          );
        }
      }
    } catch {
      return [];
    }
  }

  if (services && typeof services === "object") {
    const nested =
      (services as Record<string, unknown>).servicios ??
      (services as Record<string, unknown>).services ??
      (services as Record<string, unknown>).items;

    if (Array.isArray(nested)) {
      return nested.filter(
        (item): item is QuotationService =>
          Boolean(item && typeof item === "object"),
      );
    }
  }

  return [];
};

const getServiceCount = (services: unknown) =>
  getQuotationServices(services).length;

const statusLabel = (status: string) => {
  const value = normalize(status);

  if (value === "pendiente" || value === "pending") return "Pendiente";
  if (value === "aceptado" || value === "accepted") return "Aceptado";
  if (value === "rechazado" || value === "rejected") return "Rechazado";
  if (value === "in_review" || value === "en revisión") return "En revisión";
  if (value === "presented" || value === "pending") return "Pendiente";
  if (value === "actualizando versión" || value === "updating") return "Actualizando versión";

  return status;
};

const quotationStatusClasses = (status: string) => {
  switch (normalize(status)) {
    case "aceptado":
    case "accepted":
      return "bg-success-bg text-success border-success-line";
    case "rechazado":
    case "rejected":
      return "bg-surface-3 text-ink-2 border-line-subtle";
    case "in_review":
    case "en revisión":
      return "bg-warning-bg text-warning border-warning-line";
    case "actualizando versión":
    case "updating":
      return "bg-surface-3 text-ink-2 border-line-subtle";
    default:
      return "bg-warning-bg text-warning border-warning-line";
  }
};

const quotationStatusDot = (status: string) => {
  switch (normalize(status)) {
    case "aceptado":
    case "accepted":
      return "bg-success-fill";
    case "rechazado":
    case "rejected":
      return "bg-ink-faint";
    case "in_review":
    case "en revisión":
      return "bg-warning-fill";
    case "actualizando versión":
    case "updating":
      return "bg-ink-faint";
    default:
      return "bg-warning-fill";
  }
};

const quotationDisplayStatus = (quotation: Quotation): string => {
  if (quotation.workflow_waiting_for_document) return "Actualizando versión";
  switch (quotation.workflow_status) {
    case "presented":
      return "Pendiente";
    case "in_review":
      return "En revisión";
    case "accepted":
      return "Aceptado";
    case "rejected":
      return "Rechazado";
    default:
      return quotation.estado;
  }
};

/**
 * Registra que el cliente ha abierto el presupuesto o su PDF (migración 277).
 * No bloquea nada: si falla, o la información de privacidad 3.3 aún no está
 * en vigor, o el usuario se ha opuesto, la base de datos no registra y el
 * portal sigue igual.
 */
const recordQuotationView = (
  quotationId: string,
  versionId: string | null,
  source: "detail" | "pdf",
) => {
  void supabase
    .rpc("record_quotation_view", {
      p_quotation_id: quotationId,
      p_version_id: versionId,
      p_source: source,
    })
    .then(({ error }) => {
      if (error) console.warn("[Quotations] apertura no registrada:", error.message);
    });
};

const latestClientVisibleVersion = (
  versions: OfficialQuotationVersion[],
): OfficialQuotationVersion | undefined =>
  versions
    .filter(
      (version) =>
        Boolean(version.client_notified_at) &&
        Boolean(version.document_path) &&
        Boolean(version.document_sha256),
    )
    .sort(
      (a, b) =>
        new Date(b.published_at).getTime() -
        new Date(a.published_at).getTime(),
    )[0];

const quotationFromOfficialVersion = (
  base: Quotation,
  version: OfficialQuotationVersion,
  state: QuotationWorkflowState,
): Quotation => {
  const snapshot = version.content_snapshot as Partial<Quotation>;
  const workflowWaiting = state.current_version_id !== version.id;
  const stateStatus: QuotationStatus =
    state.workflow_status === "accepted"
      ? "Aceptado"
      : state.workflow_status === "rejected"
        ? "Rechazado"
        : "Pendiente";

  return {
    ...base,
    ...snapshot,
    id: base.id,
    // 263: fijar la modalidad publica una versión nueva con ella, así que manda la versión (lo
    // que el cliente acepta). La fila solo cubre versiones anteriores a la 263, guardadas sin ella.
    hosting_tier: snapshot.hosting_tier ?? base.hosting_tier ?? null,
    hosting_monthly_price: snapshot.hosting_tier ? snapshot.hosting_monthly_price ?? null : base.hosting_monthly_price ?? null,
    document_path: version.document_path,
    document_sha256: version.document_sha256,
    estado: stateStatus,
    workflow_status: state.workflow_status,
    workflow_version_label: version.version_label,
    workflow_waiting_for_document: workflowWaiting,
  };
};

const SectionTitle = ({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
}) => (
  <div className="mb-5 flex items-end justify-between gap-4">
    <div className="min-w-0">
      {eyebrow && (
        <p className="mb-1 m-mono text-ink-muted">
          {eyebrow}
        </p>
      )}
      <h2 className="m-h2 text-ink sm:text-[22px]">
        {title}
      </h2>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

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

export default function Quotations() {
  const { user, signOut, loading: authLoading } = useAuth();
  const [location, setLocation] = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectOwners, setProjectOwners] = useState<ProjectOwnerProfile[]>([]);

  const [acceptances, setAcceptances] = useState<QuotationAcceptance[]>([]);
  const [officialVersions, setOfficialVersions] = useState<Record<string, OfficialQuotationVersion[]>>({});
  const [changeRequests, setChangeRequests] = useState<Record<string, QuotationChangeRequest[]>>({});
  const [signedDocuments, setSignedDocuments] = useState<
  Record<string, QuotationSignedDocument[]>
>({});

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | QuotationStatus | "En revisión" | "Actualizando versión"
  >("all");

  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(
    null,
  );
  const [selectedQuotation, setSelectedQuotation] =
    useState<Quotation | null>(null);

  const [respondingQuotationId, setRespondingQuotationId] = useState<
  string | null
>(null);

const [pdfOpened, setPdfOpened] = useState(false);
const [acknowledged, setAcknowledged] = useState(false);

const isDetailMode = Boolean(selectedQuotationId);

  const navigate = useCallback(
    (path: string) => {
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
    },
    [location, setLocation],
  );

  const handleLogout = async () => {
    const result = await signOut();

    if (result.success) {
      setLocation("/");
    }
  };

  const openQuotation = useCallback((quotationId: string) => {
    const nextUrl = `${window.location.pathname}#quotation=${encodeURIComponent(
      quotationId,
    )}`;

    window.history.pushState(
      {
        modiraQuotationView: true,
        view: "quotation",
        quotationId,
      },
      "",
      nextUrl,
    );

    setSelectedQuotationId(quotationId);
setSelectedQuotation(null);
setError(null);
setPdfOpened(false);
setAcknowledged(false);
window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const closeQuotation = useCallback(() => {
    window.history.replaceState(
      { modiraQuotationView: false, view: "list" },
      "",
      window.location.pathname,
    );

    setSelectedQuotationId(null);
    setSelectedQuotation(null);
    setDetailLoading(false);
    setPdfOpened(false);
setAcknowledged(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const syncQuotationView = () => {
      const hash = window.location.hash;

      if (hash.startsWith("#quotation=")) {
  const quotationId = decodeURIComponent(
    hash.slice("#quotation=".length),
  );

  setSelectedQuotationId(quotationId);
  setSelectedQuotation(null);
  setPdfOpened(false);
  setAcknowledged(false);
} else {
        setSelectedQuotationId(null);
        setSelectedQuotation(null);
      }
    };

    syncQuotationView();

    window.addEventListener("popstate", syncQuotationView);
    window.addEventListener("hashchange", syncQuotationView);

    return () => {
      window.removeEventListener("popstate", syncQuotationView);
      window.removeEventListener("hashchange", syncQuotationView);
    };
  }, []);

  const loadQuotations = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error: quotationError } = await supabase
        .from("quotations")
        .select(
          [
            "id",
            "project_id",
            "numero_presupuesto",
            "titulo",
            "descripcion_detallada",
            "servicios_incluidos",
            "precio_base",
            "iva_porcentaje",
            "precio_total",
            "hosting_tier",
            "hosting_monthly_price",
            "irpf_aplicado",
            "irpf_porcentaje",
            "irpf_importe",
            "estado",
            "fecha_emision",
            "fecha_validez",
            "notas",
            "document_path",
            "document_sha256",
            "quotation_version",
            "created_at",
            "updated_at",
          ].join(","),
        )
        .order("created_at", { ascending: false });

      if (quotationError) throw quotationError;

      const rawQuotations = (data || []) as unknown as Quotation[];
      const quotationIds = rawQuotations.map((quotation) => quotation.id);
      if (quotationIds.length > 0) {
  const { data: signedDocumentData, error: signedDocumentError } =
    await supabase
      .from("quotation_signed_documents")
      .select(
        "id,quotation_id,official_version_id,signer_user_id,signer_name_snapshot,source_document_path,source_document_sha256,signed_document_path,signed_document_sha256,signature_image_sha256,signed_at,user_agent,created_at"
      )
      .in("quotation_id", quotationIds)
      .order("signed_at", { ascending: false });

  if (signedDocumentError) throw signedDocumentError;

  const signedDocumentMap = (
    (signedDocumentData || []) as QuotationSignedDocument[]
  ).reduce<Record<string, QuotationSignedDocument[]>>((acc, document) => {
    (acc[document.quotation_id] ||= []).push(document);
    return acc;
  }, {});

  setSignedDocuments(signedDocumentMap);
} else {
  setSignedDocuments({});
}

      let stateRows: QuotationWorkflowState[] = [];
      let versionRows: OfficialQuotationVersion[] = [];
      let requestRows: QuotationChangeRequest[] = [];

      if (quotationIds.length > 0) {
        const { data: stateData, error: stateError } = await supabase
          .from("quotation_workflow_state")
          .select("quotation_id,current_version_id,workflow_status,updated_at")
          .in("quotation_id", quotationIds);
        if (stateError) throw stateError;
        stateRows = (stateData || []) as QuotationWorkflowState[];

        const workflowIds = stateRows.map((state) => state.quotation_id);
        if (workflowIds.length > 0) {
          const [
            { data: versionData, error: versionError },
            { data: requestData, error: requestError },
          ] = await Promise.all([
            supabase
              .from("quotation_official_versions")
              .select("id,quotation_id,version_label,content_snapshot,document_path,document_sha256,is_current,published_at,client_notified_at,client_response,responded_at")
              .in("quotation_id", workflowIds)
              .order("published_at", { ascending: false }),
            supabase
              .from("quotation_change_requests")
              .select("id,quotation_id,official_version_id,request_text,request_status,requested_at,resolved_at")
              .in("quotation_id", workflowIds)
              .order("requested_at", { ascending: false }),
          ]);
          if (versionError) throw versionError;
          if (requestError) throw requestError;
          versionRows = (versionData || []) as OfficialQuotationVersion[];
          requestRows = (requestData || []) as QuotationChangeRequest[];
        }
      }

      const stateMap = Object.fromEntries(
        stateRows.map((state) => [state.quotation_id, state]),
      ) as Record<string, QuotationWorkflowState>;
      const versionMap = versionRows.reduce<Record<string, OfficialQuotationVersion[]>>(
        (acc, version) => {
          (acc[version.quotation_id] ||= []).push(version);
          return acc;
        },
        {},
      );
      const requestMap = requestRows.reduce<Record<string, QuotationChangeRequest[]>>(
        (acc, request) => {
          (acc[request.quotation_id] ||= []).push(request);
          return acc;
        },
        {},
      );

      const loadedQuotations = rawQuotations.flatMap((quotation) => {
        const workflowState = stateMap[quotation.id];
        if (!workflowState) return [quotation]; // Compatibilidad con presupuestos antiguos.

        const visibleVersion = latestClientVisibleVersion(versionMap[quotation.id] || []);
        if (!visibleVersion) return []; // No mostrar hasta que el PDF/hash oficial esté registrado.

        return [
          quotationFromOfficialVersion(quotation, visibleVersion, workflowState),
        ];
      });

      setOfficialVersions(versionMap);
      setChangeRequests(requestMap);
      setQuotations(loadedQuotations);

      const projectIds = Array.from(
        new Set(
          loadedQuotations
            .map((quotation) => quotation.project_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      if (projectIds.length > 0) {
        const { data: projectData, error: projectError } = await supabase
          .from("projects")
          .select("id,nombre,user_id")
          .in("id", projectIds);

        if (projectError) throw projectError;

        setProjects((projectData || []) as Project[]);
const ownerIds = Array.from(
  new Set(
    (projectData || [])
      .map((project) => project.user_id)
      .filter((id): id is string => Boolean(id)),
  ),
);

if (ownerIds.length > 0) {
  const { data: ownerData, error: ownerError } = await supabase.rpc(
    "get_company_profile_names",
    {
      p_user_ids: ownerIds,
    },
  );

  if (ownerError) throw ownerError;

  setProjectOwners((ownerData || []) as ProjectOwnerProfile[]);
} else {
  setProjectOwners([]);
}


      } else {
        setProjects([]);
        setProjectOwners([]);
      }

      if (loadedQuotations.length > 0) {
        const { data: acceptanceData, error: acceptanceError } =
          await supabase
            .from("quotation_acceptances")
            .select("quotation_id,accepted_at,quotation_version")
            .in(
              "quotation_id",
              loadedQuotations.map((quotation) => quotation.id),
            );

        if (acceptanceError) throw acceptanceError;

        setAcceptances((acceptanceData || []) as QuotationAcceptance[]);
      } else {
        setAcceptances([]);
      }
    } catch (loadError) {
      console.error(loadError);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "No se pudieron cargar los presupuestos.",
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadQuotationDetail = useCallback(
    async (quotationId: string) => {
      if (!user) return;

      setDetailLoading(true);
      setError(null);

      try {
        const { data, error: quotationError } = await supabase
          .from("quotations")
          .select(
            [
              "id",
              "project_id",
              "numero_presupuesto",
              "titulo",
              "descripcion_detallada",
              "servicios_incluidos",
              "precio_base",
              "iva_porcentaje",
              "precio_total",
              "hosting_tier",
              "hosting_monthly_price",
              "irpf_aplicado",
              "irpf_porcentaje",
              "irpf_importe",
              "estado",
              "fecha_emision",
              "fecha_validez",
              "notas",
              "document_path",
              "document_sha256",
              "quotation_version",
              "created_at",
              "updated_at",
            ].join(","),
          )
          .eq("id", quotationId)
          .maybeSingle();

        if (quotationError) throw quotationError;

        if (!data) {
          throw new Error("No se ha encontrado el presupuesto solicitado.");
        }

        const baseQuotation = data as unknown as Quotation;
        const { data: workflowStateData, error: workflowStateError } = await supabase
          .from("quotation_workflow_state")
          .select("quotation_id,current_version_id,workflow_status,updated_at")
          .eq("quotation_id", quotationId)
          .maybeSingle();
        if (workflowStateError) throw workflowStateError;

        let quotation = baseQuotation;
        if (workflowStateData) {
          const state = workflowStateData as QuotationWorkflowState;
          const [
            { data: versionData, error: versionError },
            { data: requestData, error: requestError },
          ] = await Promise.all([
            supabase
              .from("quotation_official_versions")
              .select("id,quotation_id,version_label,content_snapshot,document_path,document_sha256,is_current,published_at,client_notified_at,client_response,responded_at")
              .eq("quotation_id", quotationId)
              .order("published_at", { ascending: false }),
            supabase
              .from("quotation_change_requests")
              .select("id,quotation_id,official_version_id,request_text,request_status,requested_at,resolved_at")
              .eq("quotation_id", quotationId)
              .order("requested_at", { ascending: false }),
          ]);
          if (versionError) throw versionError;
          if (requestError) throw requestError;

          const versions = (versionData || []) as OfficialQuotationVersion[];
          const requests = (requestData || []) as QuotationChangeRequest[];
          const visibleVersion = latestClientVisibleVersion(versions);
          setOfficialVersions((current) => ({ ...current, [quotationId]: versions }));
          setChangeRequests((current) => ({ ...current, [quotationId]: requests }));

          if (!visibleVersion) {
            throw new Error("Este presupuesto todavía no tiene una versión oficial disponible para el cliente.");
          }
          quotation = quotationFromOfficialVersion(baseQuotation, visibleVersion, state);
        }
        setSelectedQuotation(quotation);
        recordQuotationView(quotationId, null, "detail");

        if (
          quotation.project_id &&
          !projects.some((project) => project.id === quotation.project_id)
        ) {
          const { data: projectData, error: projectError } = await supabase
            .from("projects")
            .select("id,nombre,user_id")
            .eq("id", quotation.project_id)
            .maybeSingle();

          if (projectError) throw projectError;

          if (projectData) {
            setProjects((current) => [
              ...current.filter((project) => project.id !== projectData.id),
              projectData as Project,
            ]);

            if (projectData.user_id) {
              const { data: ownerData, error: ownerError } =
                await supabase.rpc("get_company_profile_names", {
                  p_user_ids: [projectData.user_id],
                });

              if (ownerError) throw ownerError;

              setProjectOwners((current) => [
                ...current.filter((owner) => owner.id !== projectData.user_id),
                ...((ownerData || []) as ProjectOwnerProfile[]),
              ]);
            }
          }
        }
      } catch (detailError) {
        console.error(detailError);
        setError(
          detailError instanceof Error
            ? detailError.message
            : "No se pudo cargar el presupuesto.",
        );
        setSelectedQuotation(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [projects, user],
  );

  useEffect(() => {
    if (!user || authLoading) return;
    void loadQuotations();
  }, [user, authLoading, loadQuotations]);

  useEffect(() => {
    if (!selectedQuotationId || !user) return;

    const quotationFromList = quotations.find(
      (quotation) => quotation.id === selectedQuotationId,
    );

    if (quotationFromList) {
      setSelectedQuotation(quotationFromList);
    }

    void loadQuotationDetail(selectedQuotationId);
  }, [
    selectedQuotationId,
    user,
    quotations,
    loadQuotationDetail,
  ]);

  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects],
  );
const projectOwnerById = useMemo(
  () => new Map(projectOwners.map((owner) => [owner.id, owner])),
  [projectOwners],
);
  const acceptanceByQuotation = useMemo(
    () =>
      new Map(
        acceptances.map((acceptance) => [
          acceptance.quotation_id,
          acceptance,
        ]),
      ),
    [acceptances],
  );

  const counts = useMemo(
    () => ({
      total: quotations.length,
      pending: quotations.filter(
        (quotation) => quotationDisplayStatus(quotation) === "Pendiente",
      ).length,
      accepted: quotations.filter(
        (quotation) => quotationDisplayStatus(quotation) === "Aceptado",
      ).length,
      rejected: quotations.filter(
        (quotation) => quotationDisplayStatus(quotation) === "Rechazado",
      ).length,
    }),
    [quotations],
  );

  const filteredQuotations = useMemo(() => {
    const normalizedSearch = normalize(search);

    return quotations.filter((quotation) => {
      if (
        statusFilter !== "all" &&
        quotationDisplayStatus(quotation) !== statusFilter
      ) {
        return false;
      }

      if (!normalizedSearch) return true;

      const projectName = quotation.project_id
        ? projectById.get(quotation.project_id)?.nombre || ""
        : "";

      return [
        quotation.titulo,
        quotation.numero_presupuesto,
        quotation.descripcion_detallada,
        projectName,
      ]
        .map(normalize)
        .some((value) => value.includes(normalizedSearch));
    });
  }, [projectById, quotations, search, statusFilter]);

  const selectedProjectName = selectedQuotation?.project_id
    ? projectById.get(selectedQuotation.project_id)?.nombre
    : undefined;

  const projectOwnerLabel = (projectId: string | null) => {
    const ownerId = projectId ? projectById.get(projectId)?.user_id : null;

    if (!ownerId) return "Sin responsable asignado";
    if (ownerId === user?.id) return "Tú";

    return projectOwnerById.get(ownerId)?.nombre?.trim() || "Responsable del proyecto";
  };

  const selectedProjectOwnerLabel = projectOwnerLabel(
    selectedQuotation?.project_id ?? null,
  );

  const isProjectOwner = (projectId: string | null) =>
    Boolean(projectId && user?.id && projectById.get(projectId)?.user_id === user.id);

  const selectedAcceptance = selectedQuotation
    ? acceptanceByQuotation.get(selectedQuotation.id)
    : undefined;

  const isQuotationExpired = (quotation: Quotation) => {
    if (
      quotation.estado !== "Pendiente" ||
      !quotation.fecha_validez
    ) {
      return false;
    }

    return new Date(quotation.fecha_validez).getTime() < Date.now();
  };

  const createQuotationSignedUrl = async (
    quotation: Quotation,
    download = false,
  ) => {
    if (!quotation.document_path) {
      toast.error("Este presupuesto no tiene un PDF asociado.");
      return null;
    }

    const { data, error: storageError } = await supabase.storage
      .from("quotations")
      .createSignedUrl(
        quotation.document_path,
        60 * 10,
        download ? { download: true } : undefined,
      );

    if (storageError) {
      console.error(storageError);
      toast.error("No se pudo acceder al PDF del presupuesto.");
      return null;
    }

    if (!data?.signedUrl) {
      toast.error("No se pudo generar el enlace del PDF.");
      return null;
    }

    return data.signedUrl;
  };

const handleViewPdf = async (
  quotation: Quotation,
): Promise<boolean> => {
  const pdfWindow = window.open("", "_blank");

  if (!pdfWindow) {
    toast.error("El navegador ha bloqueado la apertura del PDF.");
    return false;
  }

  pdfWindow.opener = null;

  const signedUrl = await createQuotationSignedUrl(quotation);

  if (!signedUrl) {
    pdfWindow.close();
    return false;
  }

  pdfWindow.location.href = signedUrl;
  recordQuotationView(quotation.id, null, "pdf");

  return true;
};

  const handleDownloadPdf = async (quotation: Quotation) => {
    const signedUrl = await createQuotationSignedUrl(quotation, true);

    if (signedUrl) {
      window.location.assign(signedUrl);
      recordQuotationView(quotation.id, null, "pdf");
    }
  };

  const handleViewVersionPdf = async (version: OfficialQuotationVersion) => {
    if (!version.document_path || !version.document_sha256 || !version.client_notified_at) {
      toast.error("Esta versión todavía no está disponible para el cliente.");
      return;
    }
    const pdfWindow = window.open("", "_blank");
    if (!pdfWindow) {
      toast.error("El navegador ha bloqueado la apertura del PDF.");
      return;
    }
    pdfWindow.opener = null;
    const { data, error: storageError } = await supabase.storage
      .from("quotations")
      .createSignedUrl(version.document_path, 60 * 10);
    if (storageError || !data?.signedUrl) {
      pdfWindow.close();
      console.error(storageError);
      toast.error("No se pudo acceder al PDF de esta versión.");
      return;
    }
    pdfWindow.location.href = data.signedUrl;
    recordQuotationView(version.quotation_id, version.id, "pdf");
  };

  const handleDownloadVersionPdf = async (version: OfficialQuotationVersion) => {
    if (!version.document_path || !version.document_sha256 || !version.client_notified_at) {
      toast.error("Esta versión todavía no está disponible para el cliente.");
      return;
    }
    const { data, error: storageError } = await supabase.storage
      .from("quotations")
      .createSignedUrl(version.document_path, 60 * 10, { download: true });
    if (storageError || !data?.signedUrl) {
      console.error(storageError);
      toast.error("No se pudo descargar el PDF de esta versión.");
      return;
    }
    window.location.assign(data.signedUrl);
    recordQuotationView(version.quotation_id, version.id, "pdf");
  };
const handleViewSignedDocument = async (
  document: QuotationSignedDocument,
) => {
  const path = document.signed_document_path?.trim();

  if (!path) {
    toast.error("El registro no contiene la ruta del PDF firmado.");
    console.error("Documento firmado sin ruta:", document);
    return;
  }

  console.log("PDF firmado solicitado:", {
    bucket: "quotations",
    path,
    quotation_id: document.quotation_id,
    official_version_id: document.official_version_id,
  });

  const { data, error } = await supabase.storage
    .from("quotations")
    .createSignedUrl(path, 600);

  if (error) {
    console.error("Error al generar URL del PDF firmado:", {
      message: error.message,
      name: error.name,
      path,
      bucket: "quotations",
      document,
    });

    toast.error("No se ha podido abrir el PDF firmado. Inténtalo de nuevo en unos minutos.");
    return;
  }

  if (!data?.signedUrl) {
    console.error("Supabase no devolvió una URL firmada:", data);
    toast.error("No se ha podido abrir el PDF firmado. Inténtalo de nuevo en unos minutos.");
    return;
  }

  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
};

const handleDownloadSignedDocument = async (
  document: QuotationSignedDocument,
) => {
  if (!document.signed_document_path) {
    toast.error("El PDF firmado no está disponible.");
    return;
  }

  const { data, error: storageError } = await supabase.storage
    .from("quotations")
    .createSignedUrl(document.signed_document_path, 60 * 10, {
      download: true,
    });

  if (storageError || !data?.signedUrl) {
    console.error(storageError);
    toast.error("No se pudo descargar el PDF firmado.");
    return;
  }

  window.location.assign(data.signedUrl);
};
  const handleRequestQuotationChanges = async (
    quotation: Quotation,
    requestText: string,
  ) => {
    if (!quotation.workflow_status || quotation.workflow_status !== "presented") {
      throw new Error("Solo puedes solicitar cambios sobre un presupuesto presentado.");
    }
    if (quotation.workflow_waiting_for_document) {
      throw new Error("La nueva versión todavía se está preparando. Inténtalo de nuevo cuando esté disponible.");
    }
    const { error: requestError } = await supabase.rpc("request_quotation_changes", {
      p_quotation_id: quotation.id,
      p_request_text: requestText,
    });
    if (requestError) throw requestError;
    toast.success("La solicitud de cambios se ha enviado correctamente.");
    await loadQuotations();
    await loadQuotationDetail(quotation.id);
  };

const respondToQuotation = async (
  quotation: Quotation,
  nextStatus: "Aceptado" | "Rechazado",
) => {
  // La aceptación solo puede realizarse mediante firma electrónica.
  if (nextStatus === "Aceptado") {
    toast.error("Para aceptar el presupuesto debes firmarlo.");
    return;
  }

  if (quotation.estado !== "Pendiente") {
    toast.error("Este presupuesto ya no admite respuestas.");
    return;
  }

  if (
    quotation.workflow_status &&
    quotation.workflow_status !== "presented"
  ) {
    toast.error("Este presupuesto no admite nuevas respuestas.");
    return;
  }

  if (quotation.workflow_waiting_for_document) {
    toast.error(
      "La nueva versión oficial todavía no está disponible para responder.",
    );
    return;
  }

  if (!isProjectOwner(quotation.project_id)) {
    toast.error(
      "Solo el responsable del proyecto puede responder a este presupuesto.",
    );
    return;
  }

  if (!window.confirm("¿Confirmas que quieres rechazar este presupuesto?")) {
    return;
  }

  setRespondingQuotationId(quotation.id);

  try {
    const { error: rpcError } = await supabase.rpc(
      "respond_to_quotation",
      {
        p_estado: "Rechazado",
        p_quotation_id: quotation.id,
      },
    );

    if (rpcError) {
      throw rpcError;
    }

    toast.success("Presupuesto rechazado correctamente.");

    setPdfOpened(false);
    setAcknowledged(false);

    await loadQuotations();

    if (selectedQuotationId === quotation.id) {
      await loadQuotationDetail(quotation.id);
    }
  } catch (responseError) {
    console.error(responseError);

    toast.error(
      responseError instanceof Error
        ? responseError.message
        : "No se pudo registrar el rechazo.",
    );
  } finally {
    setRespondingQuotationId(null);
  }
};
const handleSignAndAcceptQuotation = async (
  quotation: Quotation,
  signaturePngBase64: string,
) => {
  if (quotation.estado !== "Pendiente") {
    toast.error("Este presupuesto ya no admite aceptación.");
    return;
  }

  if (
    quotation.workflow_status &&
    quotation.workflow_status !== "presented"
  ) {
    toast.error("Este presupuesto no admite nuevas respuestas.");
    return;
  }

  if (quotation.workflow_waiting_for_document) {
    toast.error(
      "La nueva versión oficial todavía no está disponible.",
    );
    return;
  }

  if (!isProjectOwner(quotation.project_id)) {
    toast.error(
      "Solo el responsable del proyecto puede aceptar este presupuesto.",
    );
    return;
  }

  if (!pdfOpened || !acknowledged) {
    toast.error(
      "Debes consultar el PDF y confirmar que lo has leído antes de firmar.",
    );
    return;
  }

  if (!signaturePngBase64) {
    toast.error("Debes dibujar tu firma antes de continuar.");
    return;
  }

  const currentVersion = (
    officialVersions[quotation.id] || []
  ).find(
    (version) =>
      version.is_current &&
      Boolean(version.client_notified_at) &&
      Boolean(version.document_path) &&
      Boolean(version.document_sha256),
  );

  if (!currentVersion) {
    toast.error(
      "No se ha encontrado la versión oficial vigente del presupuesto.",
    );
    return;
  }

  setRespondingQuotationId(quotation.id);

  try {
    /*
     * 1. Registrar que el cliente ha leído el PDF oficial.
     *
     * La RPC obtiene del servidor el documento y su SHA-256.
     * No enviamos esos valores desde el frontend.
     */
    const {
      data: acknowledgement,
      error: acknowledgementError,
    } = await supabase.rpc(
      "record_quotation_document_acknowledgement",
      {
        p_quotation_id: quotation.id,
      },
    );

    if (acknowledgementError) {
      throw acknowledgementError;
    }

    if (!acknowledgement?.id) {
      throw new Error(
        "No se ha podido registrar la lectura del documento.",
      );
    }

    /*
     * 1 bis. Registrar la aceptación expresa de las Condiciones generales de
     * contratación y del Acuerdo de encargo con el hash del texto mostrado;
     * el servidor rechaza si ya no es la versión vigente. Idempotente.
     */
    const { error: legalError } = await supabase.rpc(
      "record_contract_legal_acceptance",
      {
        p_quotation_id: quotation.id,
        p_contract_terms_accepted: Boolean(contractLegalHashes.contract_terms),
        p_dpa_accepted: Boolean(contractLegalHashes.data_processing_agreement),
        p_expected_hashes: { ...contractLegalHashes },
      },
    );

    if (legalError) {
      throw legalError;
    }

    /*
     * 2. Enviar la firma a la Edge Function.
     *
     * La Edge Function genera el PDF firmado y ejecuta
     * finalize_quotation_signed_acceptance.
     */
    const { data, error: signatureError } =
      await supabase.functions.invoke(
        "set-quotation-document-hash",
        {
          body: {
            action: "sign_and_accept_quotation",
            quotation_id: quotation.id,
            official_version_id: currentVersion.id,
            signature_png_base64: signaturePngBase64,
          },
        },
      );

    if (signatureError) {
      throw signatureError;
    }

    if (!data?.success) {
      throw new Error(
        data?.error ||
          "No se ha podido firmar y aceptar el presupuesto.",
      );
    }

    toast.success(
      "Presupuesto firmado y aceptado correctamente.",
    );

    setPdfOpened(false);
    setAcknowledged(false);

    await loadQuotations();
    await loadQuotationDetail(quotation.id);
  } catch (signatureError) {
    console.error(
      "Error firmando el presupuesto:",
      signatureError,
    );

    toast.error(
      signatureError instanceof Error
        ? signatureError.message
        : "No se ha podido firmar y aceptar el presupuesto.",
    );
  } finally {
    setRespondingQuotationId(null);
  }
};

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-canvas">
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

          <div className="mx-auto flex min-h-screen max-w-[1380px] items-center justify-center px-5 sm:px-8 lg:px-12">
            <div className="text-center">
              <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-brand-ink" />
              <p className="text-[12px] text-ink-muted">
                Cargando presupuestos...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isDetailMode) {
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
              <button
                type="button"
                onClick={closeQuotation}
                className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-brand-ink"
              >
                <ArrowRight className="h-3.5 w-3.5 rotate-180" />
                Volver a mis presupuestos
              </button>

              {detailLoading && !selectedQuotation ? (
                <div className="py-6">
                  <Loader2 className="h-6 w-6 animate-spin text-brand-ink" />
                </div>
              ) : selectedQuotation ? (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="mb-1 m-mono text-ink-muted">
                      Área de Cliente
                    </p>
                    <h1 className="m-page-title">
                      {selectedQuotation.titulo || "Presupuesto"}
                    </h1>
                    <p className="mt-1.5 text-sm text-ink-muted">
                      {selectedQuotation.numero_presupuesto}
                      {selectedProjectName
                        ? ` · ${selectedProjectName}`
                        : ""}
                    </p>
                    {selectedQuotation.project_id && (
                      <p className="mt-1 m-mono text-ink-muted">
                        Responsable · {selectedProjectOwnerLabel}
                      </p>
                    )}
                  </div>

                  <span
                    className={[
                      "inline-flex w-fit rounded-full border px-3 py-1.5 text-xs font-semibold",
                      quotationStatusClasses(quotationDisplayStatus(selectedQuotation)),
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "mr-2 mt-[3px] h-1.5 w-1.5 rounded-full",
                        quotationStatusDot(quotationDisplayStatus(selectedQuotation)),
                      ].join(" ")}
                    />
                    {statusLabel(quotationDisplayStatus(selectedQuotation))}
                  </span>
                </div>
              ) : null}
            </section>

            {error && !selectedQuotation ? (
              <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-8">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                    strokeWidth={1.7}
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      No se pudo cargar el presupuesto
                    </p>
                    <p className="mt-1 text-[12px] leading-5 text-ink-muted">
                      {error}
                    </p>
                  </div>
                </div>
              </div>
            ) : selectedQuotation ? (
              <QuotationDetail
                quotation={selectedQuotation}
                projectName={selectedProjectName}
                projectOwnerLabel={selectedProjectOwnerLabel}
                isProjectOwner={isProjectOwner(selectedQuotation.project_id)}
                acceptance={selectedAcceptance}
                workflowStatus={selectedQuotation.workflow_status}
                workflowWaitingForDocument={Boolean(selectedQuotation.workflow_waiting_for_document)}
                officialVersions={officialVersions[selectedQuotation.id] || []}
                changeRequests={changeRequests[selectedQuotation.id] || []}
                signedDocuments={signedDocuments[selectedQuotation.id] || []}
                onRequestChanges={(text) => handleRequestQuotationChanges(selectedQuotation, text)}
                onViewVersionPdf={handleViewVersionPdf}
                onDownloadVersionPdf={handleDownloadVersionPdf}
                onViewSignedDocument={handleViewSignedDocument}
                onDownloadSignedDocument={handleDownloadSignedDocument}
  pdfOpened={pdfOpened}
  acknowledged={acknowledged}
  onViewPdf={async () => {
    const opened = await handleViewPdf(selectedQuotation);

    if (opened) {
      setPdfOpened(true);
    }
  }}
  onDownloadPdf={() => handleDownloadPdf(selectedQuotation)}
  onAcknowledgedChange={setAcknowledged}
  onRespond={(status) =>
    respondToQuotation(selectedQuotation, status)
  }
  onSignAndAccept={(signaturePngBase64) =>
  handleSignAndAcceptQuotation(
    selectedQuotation,
    signaturePngBase64,
  )
}
  responding={
    respondingQuotationId === selectedQuotation.id
  }
/>
            ) : (
              <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-brand-ink" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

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
                  Mis presupuestos
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                  Consulta el estado, importe, documentación y toda la
                  información asociada a tus presupuestos.
                </p>
              </div>
            </div>
          </section>

          <StatGrid
            className="mb-10"
            items={[
              {
                label: "Total de presupuestos",
                value: counts.total,
                detail:
                  counts.total === 1
                    ? "Presupuesto registrado"
                    : "Presupuestos registrados",
                icon: FileText,
              },
              {
                label: "Presupuestos pendientes",
                tone: counts.pending > 0 ? ("warning" as const) : ("default" as const),
                value: counts.pending,
                detail: "Pendientes de respuesta",
                icon: Clock3,
              },
              {
                label: "Presupuestos aceptados",
                lead: true,
                value: counts.accepted,
                detail: "Aceptados",
                icon: Check,
              },
              {
                label: "Presupuestos rechazados",
                value: counts.rejected,
                detail: "Rechazados",
                icon: AlertCircle,
              },
            ]}
          />

          <section>
            <SectionTitle
              eyebrow="Cartera de presupuestos"
              title="Todos tus presupuestos"
              action={
                <span className="text-xs text-ink-muted">
                  {filteredQuotations.length} de {quotations.length}
                </span>
              }
            />

            <div className="mb-8 border border-line-subtle bg-surface p-4 sm:p-5">
              <div className="flex h-11 items-center gap-3 rounded-lg border border-line-subtle bg-surface-2 px-3.5 transition-all focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
                <Search
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  strokeWidth={1.7}
                />

                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Buscar presupuestos"
                  placeholder="Buscar presupuesto por título, número o proyecto..."
                  className="h-full min-w-0 !border-0 !bg-transparent !p-0 text-[13px] text-ink !shadow-none !outline-none placeholder:text-ink-muted focus:!border-0 focus:!outline-none focus:!ring-0 focus-visible:!border-0 focus-visible:!outline-none focus-visible:!ring-0 focus-visible:ring-offset-0"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
                <span className="mr-1 m-mono text-ink-muted">
                  Estado
                </span>

                {QUOTATION_STATUSES.map((status) => {
                  const active = statusFilter === status;
                  const label = status === "all" ? "Todos" : status;

                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      aria-pressed={active}
                      className={[
                        "min-h-9 rounded-full border px-[18px] py-2 text-[12px] font-medium transition-all",
                        active
                          ? "border-brand bg-brand text-on-brand"
                          : "border-line-subtle bg-surface text-ink-2 hover:border-line hover:bg-surface-2 hover:text-brand-ink",
                      ].join(" ")}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-8">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                    strokeWidth={1.7}
                  />

                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      No se pudieron cargar los presupuestos
                    </p>
                    <p className="mt-1 text-[12px] leading-5 text-ink-muted">
                      {error}
                    </p>
                  </div>
                </div>
              </div>
            ) : filteredQuotations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
                <FileText
                  className="mx-auto mb-4 h-7 w-7 text-ink-muted"
                  strokeWidth={1.6}
                />

                <p className="text-[14px] font-semibold text-ink">
                  {quotations.length
                    ? "No hay presupuestos que coincidan"
                    : "Todavía no tienes presupuestos"}
                </p>

                <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-ink-muted">
                  {quotations.length
                    ? "Prueba con otro título, número, proyecto o estado."
                    : "Cuando tengas un presupuesto asociado a tu cuenta aparecerá en este apartado."}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {filteredQuotations.map((quotation) => {
                  const projectName = quotation.project_id
                    ? projectById.get(quotation.project_id)?.nombre
                    : undefined;

                  const serviceCount = getServiceCount(
                    quotation.servicios_incluidos,
                  );
const signedDocument = signedDocuments[quotation.id]?.[0];
                  return (
                    <article
                      key={quotation.id}
                      className="group relative overflow-hidden rounded-2xl border border-line-subtle bg-surface transition-all duration-200 hover:-translate-y-[1px] hover:border-line hover:shadow-sm"
                    >
                      <div className="relative px-5 py-5 sm:px-7 sm:py-6">
                        <div className="flex items-start gap-6">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                className={[
                                  "inline-flex h-2 w-2 shrink-0 rounded-full",
                                  quotationStatusDot(quotationDisplayStatus(quotation)),
                                ].join(" ")}
                                aria-hidden="true"
                              />

                              <h3 className="min-w-0 text-[17px] font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-[18px]">
                                {quotation.titulo || "Presupuesto"}
                              </h3>

                              <span
                                className={[
                                  "rounded-full border px-2.5 py-1 text-xs font-semibold leading-none",
                                  quotationStatusClasses(quotationDisplayStatus(quotation)),
                                ].join(" ")}
                              >
                                {statusLabel(quotationDisplayStatus(quotation))}
                              </span>
                            </div>

                            <p className="mt-2 m-mono text-ink-muted">
                              {quotation.numero_presupuesto}
                              {projectName ? ` · ${projectName}` : ""}
                            </p>

                            {quotation.project_id && (
                              <p className="mt-1 m-mono text-ink-muted">
                                Responsable · {projectOwnerLabel(quotation.project_id)}
                              </p>
                            )}

                            <p className="mt-3 max-w-3xl text-[12px] leading-5 text-ink-muted">
                              {quotation.descripcion_detallada ||
                                "Este presupuesto todavía no tiene una descripción disponible."}
                            </p>

                            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                              <div>
                                <p className="m-mono text-ink-muted">
                                  Emisión
                                </p>
                                <p className="mt-1 text-xs font-medium text-ink-2">
                                  {formatCompactDate(quotation.fecha_emision)}
                                </p>
                              </div>

                              <div className="h-7 w-px bg-line-subtle" />

                              <div>
                                <p className="m-mono text-ink-muted">
                                  Validez
                                </p>
                                <p
                                  className={[
                                    "mt-1 text-xs font-medium",
                                    isQuotationExpired(quotation)
                                      ? "text-warning"
                                      : "text-ink-2",
                                  ].join(" ")}
                                >
                                  {formatCompactDate(quotation.fecha_validez)}
                                </p>
                              </div>

                              <div className="h-7 w-px bg-line-subtle" />

                              <div>
                                <p className="m-mono text-ink-muted">
                                  Servicios
                                </p>
                                <p className="mt-1 text-xs font-medium text-ink-2">
                                  {serviceCount
                                    ? `${serviceCount} ${
                                        serviceCount === 1
                                          ? "servicio"
                                          : "servicios"
                                      }`
                                    : "Sin servicios"}
                                </p>
                              </div>

                              <div className="h-7 w-px bg-line-subtle" />

                              <div>
                                <p className="m-mono text-ink-muted">
                                  Total
                                </p>
                                <p className="mt-1 text-xs font-semibold text-ink">
                                  {formatCurrency(quotation.precio_total)}
                                </p>
                              </div>
                            </div>

                            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-divider pt-4 text-xs">
                              <span className="inline-flex items-center gap-1.5 text-ink-muted">
                                <FileText
                                  className="h-3.5 w-3.5 text-ink-muted"
                                  strokeWidth={1.7}
                                />
                                Versión{" "}
                                {quotation.workflow_version_label || quotation.quotation_version || 1}
                              </span>

                            
                              <div className="ml-auto flex items-center gap-2">
                                {(signedDocument?.signed_document_path || quotation.document_path) && (
  <>
    <span className="hidden h-4 w-px bg-line-subtle sm:block" />

    <span className="inline-flex items-center gap-1.5 text-ink-muted">
      <Download
        className="h-3.5 w-3.5 text-ink-muted"
        strokeWidth={1.7}
      />
      {signedDocument?.signed_document_path
        ? "PDF firmado disponible"
        : "PDF disponible"}
    </span>
  </>
)}

<div className="ml-auto flex items-center gap-2">
  {signedDocument?.signed_document_path ? (
    <>
      <button
        type="button"
        onClick={() => void handleViewSignedDocument(signedDocument)}
        aria-label={`Ver PDF firmado de ${quotation.numero_presupuesto}`}
        title="Ver PDF firmado"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-success-line bg-surface text-success transition-colors hover:bg-success-bg"
      >
        <FileText
          className="h-4 w-4"
          strokeWidth={1.7}
        />
      </button>

      <button
        type="button"
        onClick={() => void handleDownloadSignedDocument(signedDocument)}
        aria-label={`Descargar PDF firmado de ${quotation.numero_presupuesto}`}
        title="Descargar PDF firmado"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-success-line bg-surface text-success transition-colors hover:bg-success-bg"
      >
        <Download
          className="h-4 w-4"
          strokeWidth={1.7}
        />
      </button>
    </>
  ) : (
    quotation.document_path && (
      <>
        <button
          type="button"
          onClick={() => void handleViewPdf(quotation)}
          aria-label={`Ver PDF de ${quotation.numero_presupuesto}`}
          title="Ver PDF"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
        >
          <FileText
            className="h-4 w-4"
            strokeWidth={1.7}
          />
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadPdf(quotation)}
          aria-label={`Descargar PDF de ${quotation.numero_presupuesto}`}
          title="Descargar PDF"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
        >
          <Download
            className="h-4 w-4"
            strokeWidth={1.7}
          />
        </button>
      </>
    )
  )}

  <button
    type="button"
    onClick={() => openQuotation(quotation.id)}
    className="inline-flex items-center gap-1.5 font-semibold text-brand-ink transition-all hover:gap-2 hover:text-brand-ink"
  >
    Consultar presupuesto
    <ArrowRight className="h-3.5 w-3.5" />
  </button>
</div>
                              
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function QuotationDetail({
  quotation,
  projectName,
  projectOwnerLabel,
  isProjectOwner,
  acceptance,
  workflowStatus,
  workflowWaitingForDocument,
  officialVersions,
changeRequests,
signedDocuments,
onRequestChanges,
onViewVersionPdf,
onDownloadVersionPdf,
onViewSignedDocument,
onDownloadSignedDocument,
  pdfOpened,
  acknowledged,
  onViewPdf,
  onDownloadPdf,
  onAcknowledgedChange,
  onRespond,
  onSignAndAccept,
  responding,
}: {
  quotation: Quotation;
  projectName?: string;
  projectOwnerLabel: string;
  isProjectOwner: boolean;
  acceptance?: QuotationAcceptance;
  workflowStatus?: WorkflowStatus;
  workflowWaitingForDocument: boolean;
 officialVersions: OfficialQuotationVersion[];
changeRequests: QuotationChangeRequest[];
signedDocuments: QuotationSignedDocument[];
onRequestChanges: (text: string) => Promise<void>;
onViewVersionPdf: (version: OfficialQuotationVersion) => Promise<void>;
onDownloadVersionPdf: (version: OfficialQuotationVersion) => Promise<void>;
onViewSignedDocument: (
  document: QuotationSignedDocument,
) => Promise<void>;
onDownloadSignedDocument: (
  document: QuotationSignedDocument,
) => Promise<void>;
  pdfOpened: boolean;
  acknowledged: boolean;
  onViewPdf: () => Promise<void>;
  onDownloadPdf: () => void;
  onAcknowledgedChange: (value: boolean) => void;
  onRespond: (status: "Aceptado" | "Rechazado") => void;
onSignAndAccept: (signaturePngBase64: string) => void;
responding: boolean;
}) {
  const [showChangeRequest, setShowChangeRequest] = useState(false);
  const [changeRequestText, setChangeRequestText] = useState("");
  const [submittingChangeRequest, setSubmittingChangeRequest] = useState(false);

  const services = getQuotationServices(quotation.servicios_incluidos);
  const visibleVersions = officialVersions
    .filter(
      (version) =>
        Boolean(version.client_notified_at) &&
        Boolean(version.document_path) &&
        Boolean(version.document_sha256),
    )
    .sort(
      (a, b) =>
        new Date(b.published_at).getTime() -
        new Date(a.published_at).getTime(),
    );
  const currentVisibleVersion = latestClientVisibleVersion(visibleVersions);
  const canRespondToWorkflow =
    !workflowStatus ||
    (workflowStatus === "presented" &&
      !workflowWaitingForDocument &&
      currentVisibleVersion?.id ===
        officialVersions.find((version) => version.is_current)?.id);
  const displayStatus = quotationDisplayStatus(quotation);

  const submitChangeRequest = async () => {
    const text = changeRequestText.trim();
    if (!text) {
      toast.error("Describe los cambios que necesitas solicitar.");
      return;
    }
    setSubmittingChangeRequest(true);
    try {
      await onRequestChanges(text);
      setChangeRequestText("");
      setShowChangeRequest(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo enviar la solicitud de cambios.",
      );
    } finally {
      setSubmittingChangeRequest(false);
    }
  };

  const ivaImporte = Number(quotation.precio_total ?? 0) -
    Number(quotation.precio_base ?? 0);

  const importeAPagar = Number(quotation.precio_total ?? 0) -
    Number(quotation.irpf_importe ?? 0);

  const expired =
    quotation.estado === "Pendiente" &&
    Boolean(quotation.fecha_validez) &&
    new Date(quotation.fecha_validez as string).getTime() < Date.now();

  return (
    <div className="space-y-8">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="border border-line-subtle bg-surface p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="m-mono text-ink-muted">
                Detalle del presupuesto
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">
                {quotation.titulo || "Presupuesto"}
              </h2>
            </div>

            {quotation.document_path && (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={onViewPdf}
                  aria-label="Ver PDF"
                  title="Ver PDF"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
                >
                  <FileText className="h-4 w-4" strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={onDownloadPdf}
                  aria-label="Descargar PDF"
                  title="Descargar PDF"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
                >
                  <Download className="h-4 w-4" strokeWidth={1.7} />
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-line-subtle">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-line-subtle bg-surface-2 px-4 py-3 m-mono text-ink-muted sm:grid-cols-[minmax(0,1fr)_72px_110px] sm:gap-0">
              <span>Servicio</span>
              <span className="hidden text-right sm:block">Cantidad</span>
              <span className="text-right">Importe</span>
            </div>

            {services.length > 0 ? (
              <div className="divide-y divide-divider">
                {services.map((service, index) => {
                  const quantity = Number(service.cantidad ?? 0);
                  const price = Number(service.precio ?? 0);

                  return (
                    <div
                      key={`${service.descripcion || "servicio"}-${index}`}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_72px_110px] sm:gap-0"
                    >
                      <span className="min-w-0 pr-4 text-[13px] leading-5 text-ink-2 [overflow-wrap:anywhere]">
                        {service.descripcion || "Servicio"}
                        <span className="mt-0.5 block text-xs text-ink-muted sm:hidden">Cantidad: {quantity}</span>
                      </span>

                      <span className="hidden text-right text-xs font-medium text-ink-2 sm:block">
                        {quantity}
                      </span>

                      <span className="text-right text-xs font-semibold text-ink">
                        {formatCurrency(quantity * price)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 py-7 text-center text-xs text-ink-muted">
                No hay servicios detallados disponibles.
              </div>
            )}
          </div>

          {quotation.descripcion_detallada && (
            <div className="mt-7 border-t border-divider pt-6">
              <p className="m-mono text-ink-muted">
                Descripción
              </p>
              <p className="mt-2 whitespace-pre-line text-[12px] leading-5 text-ink-muted">
                {quotation.descripcion_detallada}
              </p>
            </div>
          )}

          {quotation.notas && (
            <div className="mt-6 border-t border-divider pt-6">
              <p className="m-mono text-ink-muted">
                Notas
              </p>
              <p className="mt-2 whitespace-pre-line text-[12px] leading-5 text-ink-muted">
                {quotation.notas}
              </p>
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <section className="border border-line-subtle bg-surface p-5">
            <p className="m-mono text-ink-muted">
              Resumen económico
            </p>

            <div className="mt-5 space-y-3">
              <EconomicRow
                label="Base imponible"
                value={formatCurrency(quotation.precio_base)}
              />

              <EconomicRow
                label={`IVA ${Number(quotation.iva_porcentaje ?? 0)}%`}
                value={formatCurrency(ivaImporte)}
              />

              {quotation.irpf_aplicado && (
                <EconomicRow
                  label={`IRPF ${Number(quotation.irpf_porcentaje ?? 0)}%`}
                  value={`− ${formatCurrency(quotation.irpf_importe)}`}
                />
              )}

              <div className="border-t border-divider pt-4">
                <div className="flex items-end justify-between gap-4">
                  <span className="m-mono text-ink-muted">
                    A pagar
                  </span>
                  <span className="text-[21px] font-semibold tracking-tight text-ink">
                    {formatCurrency(importeAPagar)}
                  </span>
                </div>
              </div>

              {quotation.hosting_tier && quotation.hosting_tier !== "not_applicable" && (
                <div className="border-t border-divider pt-4">
                  <p className="m-mono text-ink-muted">Servicio recurrente</p>
                  <div className="mt-2 flex items-end justify-between gap-4">
                    {quotation.hosting_tier === "none" ? (
                      <span className="text-sm font-semibold tabular-nums text-ink">Sin hosting · 0 €</span>
                    ) : (
                      <>
                        <span className="text-sm text-ink">{QUOTE_HOSTING_LABELS[quotation.hosting_tier] ?? quotation.hosting_tier}</span>
                        <span className="text-sm font-semibold tabular-nums text-ink">{`${formatCurrency(quotation.hosting_monthly_price)}/mes`}</span>
                      </>
                    )}
                  </div>
                  {quotation.hosting_tier === "none" && (
                    <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                      Este proyecto no tiene cuota mensual de hosting. Tiene igualmente la garantía de 90 días al ponerse en servicio.
                    </p>
                  )}
                  {quotation.hosting_tier !== "none" && (
                    <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                      IVA incluido. No forma parte del importe a pagar: se factura cada mes desde que el proyecto entra en servicio, una sola cuota por
                      empresa. Si un plan de mantenimiento cubre el proyecto, no se cobra aparte.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="border border-line-subtle bg-surface p-5">
            <p className="m-mono text-ink-muted">
              Información
            </p>

            <div className="mt-5 space-y-4">
              <DetailInfo
                label="Número"
                value={quotation.numero_presupuesto}
              />

              <DetailInfo
                label="Emisión"
                value={formatDate(quotation.fecha_emision)}
              />

              <DetailInfo
                label="Validez"
                value={formatDate(quotation.fecha_validez)}
                valueClass={expired ? "text-warning" : undefined}
              />

              {projectName && (
                <DetailInfo label="Proyecto" value={projectName} />
              )}

              <DetailInfo
                label="Responsable"
                value={projectOwnerLabel}
              />

              <DetailInfo
                label="Versión"
                value={quotation.workflow_version_label || String(quotation.quotation_version || 1)}
              />
            </div>
          </section>

          {expired && (
            <div className="border border-warning-line bg-warning-bg px-5 py-4">
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  strokeWidth={1.7}
                />
                <p className="text-xs leading-5 text-warning">
                  La fecha de validez de este presupuesto ya ha expirado.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>

      {workflowStatus && (
        <section className="border border-line-subtle bg-surface p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="m-mono text-ink-muted">
                Historial documental
              </p>
              <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-ink">
                Versiones oficiales
              </h2>
              <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                Aquí se conservan los documentos publicados. Los borradores internos no se muestran en esta sección.
              </p>
            </div>
            {workflowStatus === "presented" &&
              !workflowWaitingForDocument &&
              quotation.estado === "Pendiente" && (
                <button
                  type="button"
                  onClick={() => setShowChangeRequest((value) => !value)}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line-subtle bg-surface px-4 py-2.5 text-xs font-semibold text-brand-ink transition-colors hover:border-brand hover:bg-surface-2"
                >
                  Solicitar cambios
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
          </div>

          {workflowWaitingForDocument && (
            <div className="mt-5 border border-warning-line bg-warning-bg px-4 py-3">
              <p className="text-xs leading-5 text-warning">
                Se está preparando una nueva versión oficial. Mientras tanto, puedes consultar la última versión publicada, pero no responder ni solicitar cambios sobre ella.
              </p>
            </div>
          )}

          {showChangeRequest && (
            <div className="mt-5 border border-line-subtle bg-surface-2 p-4 sm:p-5">
              <label className="block m-mono text-ink-muted">
                Describe los cambios solicitados
              </label>
              <textarea
                value={changeRequestText}
                onChange={(event) => setChangeRequestText(event.target.value)}
                maxLength={5000}
                rows={4}
                disabled={submittingChangeRequest}
                placeholder="Indica qué aspectos del presupuesto necesitas modificar..."
                className="mt-3 w-full resize-y rounded-lg border border-line-subtle bg-surface px-3.5 py-3 text-[12px] leading-5 text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-brand focus:ring-1 focus:ring-brand disabled:opacity-60"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-ink-muted">
                  {changeRequestText.length}/5000 caracteres
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangeRequest(false);
                      setChangeRequestText("");
                    }}
                    disabled={submittingChangeRequest}
                    className="rounded-full border border-line-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-surface-3 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitChangeRequest()}
                    disabled={submittingChangeRequest || !changeRequestText.trim()}
                    className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submittingChangeRequest && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Enviar solicitud
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="mt-5 divide-y divide-divider border-y border-divider">
            {visibleVersions.length > 0 ? (
              visibleVersions.map((version) => {
                const isCurrent = version.id === currentVisibleVersion?.id;
                return (
                  <div
                    key={version.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-semibold text-ink">
                          {version.version_label}
                        </span>
                        {isCurrent && (
                          <span className="rounded-full border border-success-line bg-success-bg px-2 py-1 text-xs font-semibold text-success">
                            Última versión publicada
                          </span>
                        )}
                        {version.client_response && (
                          <span className="rounded-full border border-line-subtle bg-surface-3 px-2 py-1 text-xs font-semibold text-ink-2">
                            {version.client_response}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Publicada el {formatDate(version.published_at)}
                      </p>
                    </div>
                   <div className="flex shrink-0 flex-wrap items-center gap-2">
  {signedDocuments
    .filter((document) => document.official_version_id === version.id)
    .map((document) => (
      <div key={document.id} className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void onViewSignedDocument(document)}
          title="Consultar PDF firmado"
          aria-label="Consultar PDF firmado"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-success-line bg-success-bg px-3 text-xs font-semibold text-success transition-colors hover:bg-success-line"
        >
          <FileText className="h-4 w-4" strokeWidth={1.7} />
          PDF firmado
        </button>

        <button
          type="button"
          onClick={() => void onDownloadSignedDocument(document)}
          title="Descargar PDF firmado"
          aria-label="Descargar PDF firmado"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-success-line bg-surface text-success transition-colors hover:bg-success-bg"
        >
          <Download className="h-4 w-4" strokeWidth={1.7} />
        </button>
      </div>
    ))}

  <button
    type="button"
    onClick={() => void onViewVersionPdf(version)}
    title={`Consultar PDF original ${version.version_label}`}
    aria-label={`Consultar PDF original ${version.version_label}`}
    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
  >
    <FileText className="h-4 w-4" strokeWidth={1.7} />
  </button>

  <button
    type="button"
    onClick={() => void onDownloadVersionPdf(version)}
    title={`Descargar PDF original ${version.version_label}`}
    aria-label={`Descargar PDF original ${version.version_label}`}
    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-2 transition-colors hover:border-brand hover:bg-surface-2 hover:text-brand-ink"
  >
    <Download className="h-4 w-4" strokeWidth={1.7} />
  </button>
</div>
                  </div>
                );
              })
            ) : (
              <p className="py-5 text-xs text-ink-muted">
                Todavía no hay versiones oficiales disponibles.
              </p>
            )}
          </div>

          {changeRequests.length > 0 && (
            <div className="mt-6">
              <p className="m-mono text-ink-muted">
                Solicitudes de cambios
              </p>
              <div className="mt-3 space-y-3">
                {changeRequests.map((request) => (
                  <div
                    key={request.id}
                    className="border border-line-subtle px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-2">
                        {formatDate(request.requested_at)}
                      </span>
                      <span className="rounded-full border border-line-subtle bg-surface-3 px-2 py-1 text-xs font-semibold text-ink-2">
                        {request.request_status === "open"
                          ? "En revisión"
                          : request.request_status === "resolved"
                            ? "Resuelta"
                            : "Cancelada"}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-muted">
                      {request.request_text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {displayStatus === "Pendiente" && canRespondToWorkflow && !isProjectOwner && (
        <div className="border border-warning-line bg-warning-bg px-5 py-4">
          <p className="text-xs leading-5 text-warning">
            Solo el responsable del proyecto puede aceptar este presupuesto.
          </p>
        </div>
      )}

      {displayStatus === "Pendiente" && canRespondToWorkflow && (
  <QuotationAcceptanceCard
    pdfOpened={pdfOpened}
    acknowledged={acknowledged}
    responding={responding}
    hasPdf={Boolean(quotation.document_path)}
    isProjectOwner={isProjectOwner}
    onOpenPdf={onViewPdf}
    onAcknowledgedChange={onAcknowledgedChange}
    onAccept={onSignAndAccept}
    onReject={() => onRespond("Rechazado")}
  />
)}

      {displayStatus === "Aceptado" && (
        <section className="border border-success-line bg-success-bg p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <Check
              className="mt-0.5 h-5 w-5 shrink-0 text-success"
              strokeWidth={1.8}
            />

            <div>
              <p className="text-[13px] font-semibold text-success">
                Presupuesto aceptado
              </p>
              <p className="mt-1 text-xs leading-5 text-ink-2">
                La aceptación se ha registrado mediante el flujo contractual
                del presupuesto.
              </p>

              {acceptance && (
                <p className="mt-2 text-xs font-medium text-ink-2">
                  Aceptado el {formatDate(acceptance.accepted_at)} · Versión{" "}
                  {acceptance.quotation_version}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {displayStatus === "Rechazado" && (
        <section className="border border-line-subtle bg-surface p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted"
              strokeWidth={1.7}
            />

            <div>
              <p className="text-[13px] font-semibold text-ink-2">
                Presupuesto rechazado
              </p>
              <p className="mt-1 text-xs leading-5 text-ink-muted">
                Este presupuesto ya ha recibido una respuesta.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
/*
 * Hashes de las condiciones de contratación y del acuerdo de encargo que se
 * han mostrado completos y aceptado en la tarjeta visible. Los comprueba
 * record_contract_legal_acceptance (migración 230).
 */
const contractLegalHashes: Partial<Record<"contract_terms" | "data_processing_agreement", string>> = {};

function QuotationAcceptanceCard({
  pdfOpened,
  acknowledged,
  responding,
  hasPdf,
  isProjectOwner,
  onOpenPdf,
  onAcknowledgedChange,
  onAccept,
  onReject,
}: {
  pdfOpened: boolean;
  acknowledged: boolean;
  responding: boolean;
  hasPdf: boolean;
  isProjectOwner: boolean;
  onOpenPdf: () => Promise<void>;
  onAcknowledgedChange: (value: boolean) => void;
  onAccept: (signaturePngBase64: string) => void;
  onReject: () => void;
}) {
  const [showSignaturePanel, setShowSignaturePanel] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [contractAccepted, setContractAccepted] = useState(false);
  const [dpaAccepted, setDpaAccepted] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const acceptanceReady =
    isProjectOwner &&
    hasPdf &&
    pdfOpened &&
    acknowledged &&
    contractAccepted &&
    dpaAccepted &&
    !responding;

  const getCanvasPoint = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return { x: 0, y: 0 };
    }

    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context || responding) return;

    event.preventDefault();

    canvas.setPointerCapture(event.pointerId);

    const point = getCanvasPoint(event);

    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#182A45";

    drawingRef.current = true;
    setHasSignature(true);
  };

  const draw = (
    event: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    if (!drawingRef.current) return;

    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) return;

    event.preventDefault();

    const point = getCanvasPoint(event);

    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }

    setHasSignature(false);
  };

  const cancelSignature = () => {
    setShowSignaturePanel(false);
    clearSignature();
  };

  const submitSignature = () => {
    const canvas = canvasRef.current;

    if (!canvas || !hasSignature) {
      toast.error("Dibuja tu firma antes de continuar.");
      return;
    }

    const dataUrl = canvas.toDataURL("image/png");
    const signaturePngBase64 = dataUrl.split(",")[1];

    if (!signaturePngBase64) {
      toast.error("No se ha podido leer la firma.");
      return;
    }

    onAccept(signaturePngBase64);
  };

  return (
    <section className="border border-line-subtle bg-surface p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-brand-ink">
          <ShieldCheck
            className="h-4 w-4"
            strokeWidth={1.7}
          />
        </div>

        <div>
          <p className="m-mono text-ink-muted">
            Aceptación contractual
          </p>

          <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-ink">
            Aceptar presupuesto
          </h2>

          <p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-ink-muted">
            Consulta el PDF, confirma que lo has leído y firma el
            presupuesto para registrar tu aceptación.
          </p>
        </div>
      </div>

      <div className="mt-5 border border-line-subtle bg-surface-2 p-4">
        <div className="flex items-start gap-3">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
            strokeWidth={1.7}
          />

          <p className="text-xs leading-5 text-ink-2">
            La aceptación quedará vinculada a la versión oficial del
            presupuesto. La firma se incorporará a un PDF firmado
            independiente, conservando el documento original.
          </p>
        </div>
      </div>

      <div className="mt-5">
        <button
          type="button"
          onClick={onOpenPdf}
          disabled={!hasPdf || responding}
          className={[
            "inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold transition-colors",
            hasPdf
              ? "border-line-subtle bg-surface text-brand-ink hover:border-brand hover:bg-surface-2"
              : "cursor-not-allowed border-line-subtle bg-surface-2 text-ink-muted",
          ].join(" ")}
        >
          <FileText
            className="h-3.5 w-3.5"
            strokeWidth={1.7}
          />

          {!hasPdf
            ? "PDF no disponible"
            : pdfOpened
              ? "Volver a consultar PDF"
              : "Consultar PDF antes de aceptar"}
        </button>
      </div>

      <div className="mt-5 border-t border-divider pt-5">
        <label
          className={[
            "flex items-start gap-3",
            pdfOpened && !responding
              ? "cursor-pointer"
              : "cursor-not-allowed",
          ].join(" ")}
        >
          <input
            type="checkbox"
            checked={acknowledged}
            disabled={!pdfOpened || responding}
            onChange={(event) => {
              const checked = event.target.checked;

              onAcknowledgedChange(checked);

              if (!checked) {
                setShowSignaturePanel(false);
                clearSignature();
              }
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-line text-brand-ink accent-brand-ink disabled:cursor-not-allowed disabled:opacity-50"
          />

          <span
            className={[
              "text-xs leading-5",
              pdfOpened
                ? "text-ink-2"
                : "text-ink-muted",
            ].join(" ")}
          >
            He leído y revisado el documento PDF correspondiente a
            este presupuesto y declaro haber tenido acceso a su
            contenido, incluidos el alcance de los trabajos, los
            importes y las condiciones.
          </span>
        </label>


        {!pdfOpened && hasPdf && (
          <p className="mt-2 ml-7 text-xs text-ink-muted">
            Consulta primero el PDF para poder marcar esta casilla.
          </p>
        )}

        {pdfOpened && !acknowledged && isProjectOwner && (
          <p className="mt-2 ml-7 text-xs text-warning">
            Marca la casilla para continuar. Después acepta las condiciones de contratación y el acuerdo de encargo.
          </p>
        )}

        {isProjectOwner && (
          <div className="mt-4 space-y-3">
            <LegalDocumentConsent
              type="contract_terms"
              webUrl={LEGAL_LINKS.contract}
              checked={contractAccepted}
              disabled={responding}
              label="Acepto las condiciones generales de contratación de proyectos, que forman parte del contrato."
              onChange={(value, doc) => {
                if (value && doc) contractLegalHashes.contract_terms = doc.content_hash;
                else delete contractLegalHashes.contract_terms;
                setContractAccepted(value);
              }}
            />
            <LegalDocumentConsent
              type="data_processing_agreement"
              webUrl={LEGAL_LINKS.dpa}
              checked={dpaAccepted}
              disabled={responding}
              label="En nombre de mi empresa, como responsable del tratamiento, acepto el acuerdo de encargo del tratamiento de datos con Modira."
              onChange={(value, doc) => {
                if (value && doc) contractLegalHashes.data_processing_agreement = doc.content_hash;
                else delete contractLegalHashes.data_processing_agreement;
                setDpaAccepted(value);
              }}
            />
          </div>
        )}
      </div>

      {!showSignaturePanel && (
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={responding}
            onClick={onReject}
            className="rounded-full border border-line-subtle bg-surface px-5 py-2.5 text-xs font-semibold text-ink-2 transition-colors hover:border-line hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Rechazar
          </button>

          <button
            type="button"
            disabled={!acceptanceReady}
            onClick={() => setShowSignaturePanel(true)}
            className={[
              "inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-colors",
              acceptanceReady
                ? "bg-brand text-on-brand hover:bg-brand-hover"
                : "cursor-not-allowed bg-surface-3 text-ink-muted",
            ].join(" ")}
          >
            Aceptar presupuesto
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showSignaturePanel && (
        <div className="mt-6 border border-line-subtle bg-surface-2 p-4 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="m-mono text-ink-muted">
                Firma del cliente
              </p>

              <h3 className="mt-1 text-[16px] font-semibold text-ink">
                Firma dentro del recuadro
              </h3>

              <p className="mt-1 text-xs leading-5 text-ink-muted">
                Dibuja tu firma con el ratón, el dedo o un lápiz táctil.
                Si no te convence, puedes borrarla y repetirla.
              </p>
            </div>

            <button
              type="button"
              onClick={clearSignature}
              disabled={responding || !hasSignature}
              className="w-fit rounded-full border border-line-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              Borrar firma
            </button>
          </div>

          {/* Fondo blanco fijo en ambos temas: es el «papel» de la firma que se
              incrusta en el PDF; el trazo oscuro debe verse siempre. */}
          <div className="mt-4 overflow-hidden rounded-lg border border-line bg-white">
            <canvas
              ref={canvasRef}
              width={1000}
              height={260}
              aria-label="Área para dibujar la firma"
              onPointerDown={startDrawing}
              onPointerMove={draw}
              onPointerUp={stopDrawing}
              onPointerCancel={stopDrawing}
              onPointerLeave={stopDrawing}
              className="block h-[170px] w-full touch-none sm:h-[210px]"
              style={{ touchAction: "none" }}
            />
          </div>

          <p className="mt-2 text-xs text-ink-muted">
            La firma se incorporará al documento PDF de aceptación.
          </p>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={cancelSignature}
              disabled={responding}
              className="rounded-full border border-line-subtle bg-surface px-5 py-2.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={submitSignature}
              disabled={responding || !hasSignature}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {responding && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}

              Firmar y aceptar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
function EconomicRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-ink-muted">{label}</span>
      <span className="font-medium text-ink-2">{value}</span>
    </div>
  );
}

function DetailInfo({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div>
      <p className="m-mono text-ink-muted">
        {label}
      </p>
      <p
        className={[
          "mt-1 text-xs font-medium text-ink-2",
          valueClass || "",
        ].join(" ")}
      >
        {value}
      </p>
    </div>
  );
}
