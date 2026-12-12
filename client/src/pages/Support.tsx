import { StatGrid } from "@/components/modira/PageKit";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import TicketFeedback from "@/components/support/TicketFeedback";
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  CircleHelp,
  Clock3,
  FileText,
  Home,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Receipt,
  Search,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import  ClientFloatingActions  from "@/components/ClientFloatingActions";

type TicketStatus = "abierto" | "en_progreso" | "cerrado";
type TicketPriority = "baja" | "normal" | "alta" | "urgente";

type SupportTicket = {
  id: string;
  /** 248: número correlativo («T-00042»). */
  ticket_number?: number | null;
  user_id: string;
  company_id: string | null;
  titulo: string;
  descripcion: string;
  prioridad: TicketPriority;
  estado: TicketStatus;
  created_at: string;
  updated_at: string | null;
  fecha_cierre?: string | null;
};

const STATUS_LABELS: Record<TicketStatus, string> = {
  abierto: "Abierto",
  en_progreso: "En progreso",
  cerrado: "Cerrado",
};

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  baja: "Baja",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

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

export default function Support() {
  const { user, loading: authLoading, signOut } = useAuth();
  const [location, setLocation] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState<"todos" | TicketStatus>("todos");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [newTicket, setNewTicket] = useState({
    titulo: "",
    descripcion: "",
  });

  const fetchTickets = async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from("support_tickets")
        .select(
          "id, user_id, company_id, titulo, descripcion, prioridad, estado, created_at, updated_at, fecha_cierre"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (fetchError) throw fetchError;
      setTickets((data || []) as SupportTicket[]);
    } catch (err: any) {
      console.error("Error cargando soporte:", err);
      setError(err?.message || "No se han podido cargar las solicitudes de soporte.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [user]);

  const handleLogout = async () => {
    await signOut();
    setLocation("/login");
  };

  const handleCreateTicket = async () => {
    if (!user) return;

    const titulo = newTicket.titulo.trim();
    const descripcion = newTicket.descripcion.trim();

    if (!titulo || !descripcion) {
      toast.error("Completa el asunto y la descripción.");
      return;
    }

    if (titulo.length < 3) {
      toast.error("El asunto debe tener al menos 3 caracteres.");
      return;
    }

    if (descripcion.length < 10) {
      toast.error("Describe la solicitud con al menos 10 caracteres para que podamos ayudarte.");
      return;
    }

    if (titulo.length > 200) {
      toast.error("El asunto no puede superar los 200 caracteres.");
      return;
    }

    if (descripcion.length > 5000) {
      toast.error("La descripción no puede superar los 5.000 caracteres.");
      return;
    }

    try {
      setSubmitting(true);

      // La BD fija usuario, empresa, prioridad (normal), estado y categoría.
      // La prioridad la decide el equipo de soporte al revisar la solicitud.
      const { error: createError } = await supabase.rpc("create_support_ticket", {
        p_titulo: titulo,
        p_descripcion: descripcion,
      });

      if (createError) throw createError;

      toast.success("Solicitud enviada correctamente.");
      setNewTicket({ titulo: "", descripcion: "" });
      setIsCreateOpen(false);
      await fetchTickets();
    } catch (err: any) {
      console.error("Error creando ticket:", err);
      toast.error(err?.message || "No se ha podido crear la solicitud.");
    } finally {
      setSubmitting(false);
    }
  };

  const counts = useMemo(
    () => ({
      total: tickets.length,
      abierto: tickets.filter((ticket) => ticket.estado === "abierto").length,
      en_progreso: tickets.filter((ticket) => ticket.estado === "en_progreso").length,
      cerrado: tickets.filter((ticket) => ticket.estado === "cerrado").length,
    }),
    [tickets]
  );

  const filteredTickets = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return tickets.filter((ticket) => {
      const matchesFilter = activeFilter === "todos" || ticket.estado === activeFilter;
      const matchesSearch =
        !term ||
        ticket.titulo.toLowerCase().includes(term) ||
        ticket.descripcion.toLowerCase().includes(term) ||
        ticket.id.toLowerCase().includes(term);

      return matchesFilter && matchesSearch;
    });
  }, [tickets, activeFilter, searchTerm]);

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-7 w-7 animate-spin text-brand-ink" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <ClientAreaSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((value) => !value)}
        location={location}
        onNavigate={setLocation}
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
                  Soporte técnico
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                  Gestiona tus solicitudes de soporte y consulta el estado de cada incidencia.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[12px] font-semibold text-on-brand shadow-none transition hover:bg-brand-hover"
              >
                <Plus className="h-4 w-4" />
                Nueva solicitud
              </button>
            </div>
          </section>

          {/* ----------------------------------------------------------
              RESUMEN — misma estructura visual que Projects.
          ---------------------------------------------------------- */}
          <StatGrid
            className="mb-10"
            items={[
              {
                label: "Total de solicitudes",
                value: counts.total,
                detail: counts.total === 1 ? "Solicitud registrada" : "Solicitudes registradas",
                icon: MessageSquare,
              },
              {
                label: "Solicitudes abiertas",
                value: counts.abierto,
                detail: "Pendientes de atención",
                icon: Clock3,
              },
              {
                label: "En progreso",
                lead: true,
                value: counts.en_progreso,
                detail: "Siendo atendidas",
                icon: AlertCircle,
              },
              {
                label: "Solicitudes cerradas",
                value: counts.cerrado,
                detail: "Finalizadas",
                icon: Check,
              },
            ]}
          />

          {/* ----------------------------------------------------------
              SOLICITUDES — misma composición que la cartera de Projects.
          ---------------------------------------------------------- */}
          <section>
            <div className="mb-5 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="mb-1 m-mono text-ink-muted">
                  Soporte
                </p>
                <h2 className="m-h2 text-ink sm:text-[22px]">
                  Todas tus solicitudes
                </h2>
              </div>
              <span className="shrink-0 text-xs text-ink-muted">
                {filteredTickets.length} de {tickets.length}
              </span>
            </div>

            <div className="mb-8 border border-line-subtle bg-surface p-4 sm:p-5">
              <div className="flex h-11 items-center gap-3 rounded-lg border border-line-subtle bg-surface-2 px-3.5 transition-all focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
                <Search
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  strokeWidth={1.7}
                />
                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  aria-label="Buscar solicitudes de soporte"
                  placeholder="Buscar solicitud por asunto o descripción..."
                  className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-ink shadow-none outline-none placeholder:text-ink-muted focus:border-0 focus:outline-none focus:ring-0"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
                <span className="mr-1 m-mono text-ink-muted">
                  Estado
                </span>
                {(
                  [
                    ["todos", "Todos"],
                    ["abierto", "Abiertas"],
                    ["en_progreso", "En progreso"],
                    ["cerrado", "Cerradas"],
                  ] as const
                ).map(([value, label]) => {
                  const active = activeFilter === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setActiveFilter(value)}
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

            {error && (
              <div className="mb-5 border border-danger-line bg-danger-bg px-4 py-3 text-[12px] text-danger">
                {error}
              </div>
            )}

            {loading ? (
              <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
                <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-brand-ink" />
                <p className="text-[12px] text-ink-muted">Cargando solicitudes...</p>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
                <MessageSquare className="mx-auto mb-4 h-7 w-7 text-ink-muted" strokeWidth={1.6} />
                <p className="text-[14px] font-semibold text-ink">
                  {tickets.length ? "No hay solicitudes que coincidan" : "Todavía no tienes solicitudes"}
                </p>
                <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-ink-muted">
                  {tickets.length
                    ? "Prueba con otro término de búsqueda o estado."
                    : "Puedes crear una nueva solicitud para que el equipo de Modira pueda revisarla."}
                </p>
                {tickets.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(true)}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-on-brand hover:bg-brand-hover"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nueva solicitud
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {filteredTickets.map((ticket) => {
                  const statusDot =
                    ticket.estado === "abierto"
                      ? "bg-warning-fill"
                      : ticket.estado === "en_progreso"
                        ? "bg-brand"
                        : "bg-success-fill";

                  return (
                    <article
                      key={ticket.id}
                      className="group relative overflow-hidden rounded-2xl border border-line-subtle bg-surface transition-all duration-200 hover:-translate-y-[1px] hover:border-line hover:shadow-sm"
                    >
                      <div className="relative px-5 py-5 sm:px-7 sm:py-6">
                        <div className="flex items-start gap-6">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                className={`inline-flex h-2 w-2 shrink-0 rounded-full ${statusDot}`}
                                aria-hidden="true"
                              />
                              <h3 className="min-w-0 text-[17px] font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-[18px]">
                                {ticket.titulo}
                              </h3>
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                                  ticket.estado === "abierto"
                                    ? "bg-warning-bg text-warning"
                                    : ticket.estado === "en_progreso"
                                      ? "bg-success-bg text-success"
                                      : ticket.estado === "cerrado"
                                        ? "bg-sched-bg text-sched"
                                        : "bg-success-bg text-success"
                                }`}
                              >
                                {STATUS_LABELS[ticket.estado] ?? ticket.estado}
                              </span>
                              {ticket.prioridad ? (
                                <span className="inline-flex items-center rounded-full border border-line-subtle bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                                  Prioridad {(PRIORITY_LABELS[ticket.prioridad] ?? ticket.prioridad).toLowerCase()}
                                </span>
                              ) : null}
                            </div>

                            <p className="mt-2 line-clamp-2 max-w-3xl text-[12px] leading-5 text-ink-muted">
                              {ticket.descripcion}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <Clock3 className="h-3.5 w-3.5" />
                                Creado el {formatDate(ticket.created_at)}
                              </span>
                              {ticket.updated_at && ticket.updated_at !== ticket.created_at && (
                                <span>Actualizado el {formatDate(ticket.updated_at)}</span>
                              )}
                              <span className="font-mono">{ticket.ticket_number ? `T-${String(ticket.ticket_number).padStart(5, "0")}` : `#${ticket.id.slice(0, 8)}`}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedTicket(ticket)}
                            aria-label={`Ver solicitud ${ticket.titulo}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-full border border-line-subtle bg-surface text-brand-ink transition hover:border-line hover:bg-surface-2 lg:self-center"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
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

      {isCreateOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-brand-hover/20 px-4 py-4 backdrop-blur-[2px] sm:py-6">
          <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[560px] flex-col overflow-hidden border border-line-subtle bg-surface shadow-none sm:max-h-[calc(100dvh-3rem)]">
            <div className="flex shrink-0 items-start justify-between border-b border-line-subtle px-6 py-5">
              <div>
                <p className="m-mono text-ink-muted">Soporte</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">Nueva solicitud</h2>
                <p className="mt-1 text-[12px] leading-5 text-ink-muted">
                  Describe el problema para que el equipo pueda revisarlo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-surface-3 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6">
              <div className="space-y-5">
                <label htmlFor="support-title" className="text-xs font-semibold text-ink">
                  Asunto
                </label>
                <input
                  id="support-title"
                  maxLength={200}
                  value={newTicket.titulo}
                  onChange={(event) => setNewTicket((current) => ({ ...current, titulo: event.target.value }))}
                  placeholder="Ej. Problema con una factura"
                  className="mt-2 h-10 w-full rounded-lg border border-line bg-surface px-3 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10"
                />
                <p className="mt-1 text-right text-xs text-ink-muted">{newTicket.titulo.length}/200</p>
              </div>


              <div>
                <label htmlFor="support-description" className="text-xs font-semibold text-ink">
                  Descripción
                </label>
                <textarea
                  id="support-description"
                  maxLength={5000}
                  rows={7}
                  value={newTicket.descripcion}
                  onChange={(event) => setNewTicket((current) => ({ ...current, descripcion: event.target.value }))}
                  placeholder="Explica qué ocurre, desde cuándo sucede y cualquier detalle que pueda ayudarnos..."
                  className="mt-2 w-full resize-none rounded-lg border border-line bg-surface px-3 py-3 text-[12px] leading-5 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10"
                />
                <p className="mt-1 text-right text-xs text-ink-muted">{newTicket.descripcion.length}/5.000</p>
              </div>
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-line-subtle px-6 py-4">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink-2 hover:bg-surface-2"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCreateTicket}
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-on-brand hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Enviar solicitud
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedTicket && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-brand-hover/20 px-4 py-4 backdrop-blur-[2px] sm:py-6">
          <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[680px] flex-col overflow-hidden border border-line-subtle bg-surface shadow-none sm:max-h-[calc(100dvh-3rem)]">
            <div className="flex shrink-0 items-start justify-between border-b border-line-subtle px-6 py-5">
              <div className="min-w-0 pr-4">
                <p className="m-mono text-ink-muted">Solicitud de soporte</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">{selectedTicket.titulo}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-3 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6">
              <div className="space-y-6">
                <div className="flex flex-wrap gap-2">
                <span
                  className={`rounded-full border px-2.5 py-1 m-mono ${
                    selectedTicket.estado === "abierto"
                      ? "border-warning-line bg-warning-bg text-warning"
                      : selectedTicket.estado === "cerrado"
                        ? "border-line-subtle bg-sched-bg text-sched"
                        : "border-success-line bg-success-bg text-success"
                  }`}
                >
                  {STATUS_LABELS[selectedTicket.estado]}
                </span>
                <span className="rounded-full border border-line-subtle bg-surface-2 px-2.5 py-1 m-mono text-ink-2">
                  Prioridad {PRIORITY_LABELS[selectedTicket.prioridad] ?? selectedTicket.prioridad}
                </span>
              </div>

              <div className="border-y border-line-subtle py-5">
                <p className="mb-2 m-mono text-ink-muted">Descripción</p>
                <p className="whitespace-pre-wrap text-[13px] leading-6 text-ink-2">{selectedTicket.descripcion}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <p className="m-mono text-ink-muted">Creada</p>
                  <p className="mt-1 text-[12px] font-medium text-ink">{formatDateTime(selectedTicket.created_at)}</p>
                </div>
                <div>
                  <p className="m-mono text-ink-muted">Última actualización</p>
                  <p className="mt-1 text-[12px] font-medium text-ink">{formatDateTime(selectedTicket.updated_at)}</p>
                </div>
                <div>
                  <p className="m-mono text-ink-muted">Cierre</p>
                  <p className="mt-1 text-[12px] font-medium text-ink">{formatDateTime(selectedTicket.fecha_cierre)}</p>
                </div>
              </div>

              {selectedTicket.estado === "cerrado" && (
                <div className="flex items-center gap-3 border border-line-subtle bg-success-bg px-4 py-3 text-xs text-success">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Esta solicitud ha sido cerrada por el equipo de soporte.
                </div>
              )}
              {selectedTicket.estado === "cerrado" && <TicketFeedback ticketId={selectedTicket.id} />}
            </div>

            </div>

            <div className="flex shrink-0 justify-end border-t border-line-subtle px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-on-brand hover:bg-brand-hover"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
