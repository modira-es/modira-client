import { useEffect } from "react";
import { Route, Switch, Redirect } from "wouter";

import ClientRoute from "@/components/ClientRoute";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import NotFound from "@/pages/NotFound";
import Auth from "@/pages/Auth";
import ResetPassword from "@/pages/ResetPassword";
// import QuotationView from "@/pages/QuotationView";
import ClientArea from "@/pages/ClientArea";
import Billing from "@/pages/Billing";
import DocumentsList from "@/pages/DocumentsList";
import ProjectsList from "@/components/ProjectsList";
import Quotations from "@/pages/Quotations";
import Support from "@/pages/Support";
import ClientMaintenance from "@/pages/ClientMaintenance";
import ClientAutomationDetail from "@/pages/ClientAutomationDetail";

import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider } from "./contexts/AuthContext";
import SessionSecurityGate from "./components/SessionSecurityGate";

function Router() {
  return (
    <Switch>
      {/* Página principal: redirige al acceso de clientes */}
      <Route path="/">
        <Redirect to="/auth" />
      </Route>

      {/* Autenticación de clientes */}
      <Route path="/auth" component={Auth} />

      <Route
        path="/auth/reset-password"
        component={ResetPassword}
      />

      {/* Visualización individual de un presupuesto
      <Route
        path="/presupuesto/:id"
        component={QuotationView}
      /> */}

      {/* Área de clientes */}
      <Route
        path="/area-cliente"
        component={() => (
          <ClientRoute>
            <ClientArea />
          </ClientRoute>
        )}
      />

      {/* Proyectos */}
      <Route
        path="/area-cliente/proyectos"
        component={() => (
          <ClientRoute>
            <ProjectsList />
          </ClientRoute>
        )}
      />

      {/* Presupuestos */}
      <Route
        path="/area-cliente/presupuestos"
        component={() => (
          <ClientRoute>
            <Quotations />
          </ClientRoute>
        )}
      />

      {/* Facturación */}
      <Route
        path="/area-cliente/facturacion"
        component={() => (
          <ClientRoute>
            <Billing />
          </ClientRoute>
        )}
      />

      {/* Documentos */}
      <Route
        path="/area-cliente/documentos"
        component={() => (
          <ClientRoute>
            <DocumentsList />
          </ClientRoute>
        )}
      />

      {/* Soporte */}
      <Route
        path="/area-cliente/soporte"
        component={() => (
          <ClientRoute>
            <Support />
          </ClientRoute>
        )}
      />

      {/* Mantenimiento */}
      <Route
        path="/area-cliente/mantenimiento"
        component={() => (
          <ClientRoute>
            <ClientMaintenance />
          </ClientRoute>
        )}
      />

      <Route
        path="/area-cliente/mantenimiento/personalizado"
        component={() => (
          <ClientRoute>
            <ClientMaintenance />
          </ClientRoute>
        )}
      />

      {/* Detalle de una automatización (Fase 3.2) */}
      <Route path="/area-cliente/mantenimiento/automatizaciones/:id">
        {(params) => (
          <ClientRoute>
            <ClientAutomationDetail id={params.id} />
          </ClientRoute>
        )}
      </Route>

      <Route
        path="/area-cliente/mantenimiento/planes"
        component={() => (
          <ClientRoute>
            <ClientMaintenance />
          </ClientRoute>
        )}
      />

      {/* Página 404 */}
      <Route path="/404" component={NotFound} />

      {/* Ruta alternativa para páginas inexistentes */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    const savedScroll = sessionStorage.getItem(
      "modira_restore_scroll"
    );

    if (!savedScroll) return;

    sessionStorage.removeItem("modira_restore_scroll");

    const scrollY = Number(savedScroll);

    if (!Number.isFinite(scrollY)) return;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({
          top: scrollY,
          behavior: "instant",
        });
      });
    });
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <ThemeProvider defaultTheme="system" switchable>
          <TooltipProvider>
            <Toaster />
            <SessionSecurityGate>
              <Router />
            </SessionSecurityGate>
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;