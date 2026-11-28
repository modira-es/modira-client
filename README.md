# Modira Client

Portal privado de clientes de Modira.

## Objetivo

Esta aplicación permite a clientes autenticados consultar y gestionar su relación con Modira: perfil, proyectos, presupuestos, facturación, documentos, soporte y mantenimiento.

## Stack

- React 19 + TypeScript.
- Vite + esbuild.
- Wouter.
- Tailwind CSS 4 y componentes Radix/shadcn.
- Supabase Auth, PostgreSQL, RLS, RPC y Edge Functions.
- Express + tRPC para el servidor auxiliar.
- Stripe para checkout, pagos y facturación.
- Vitest.

## Desarrollo

Ejecutar desde esta carpeta:

```powershell
npm install
npm run dev
npm run check
npm run build
npm run start
npm test
npm run format
```

Scripts definidos en `package.json`:

- `dev`: arranca `server/_core/index.ts` en modo desarrollo.
- `build`: compila frontend con Vite y servidor con esbuild.
- `start`: ejecuta el bundle de producción.
- `check`: comprobación TypeScript sin emitir archivos.
- `test`: Vitest.
- `format`: Prettier.
- `db:push`: mensaje informativo; las migraciones se gestionan mediante Supabase.

## Rutas

El router está en `client/src/App.tsx`.

| Ruta | Componente | Acceso |
|---|---|---|
| `/` | redirección a `/auth` | público |
| `/auth` | `client/src/pages/Auth.tsx` | público |
| `/auth/reset-password` | `client/src/pages/ResetPassword.tsx` | recuperación |
| `/area-cliente` | `client/src/pages/ClientArea.tsx` | autenticado |
| `/area-cliente/proyectos` | `client/src/components/ProjectsList.tsx` | autenticado |
| `/area-cliente/presupuestos` | `client/src/pages/Quotations.tsx` | autenticado |
| `/area-cliente/facturacion` | `client/src/pages/Billing.tsx` | autenticado |
| `/area-cliente/documentos` | `client/src/pages/DocumentsList.tsx` | autenticado |
| `/area-cliente/soporte` | `client/src/pages/Support.tsx` | autenticado |
| `/area-cliente/mantenimiento` | `client/src/pages/ClientMaintenance.tsx` | autenticado |
| `/area-cliente/mantenimiento/personalizado` | `client/src/pages/ClientMaintenance.tsx` | autenticado |
| `/area-cliente/mantenimiento/planes` | `client/src/pages/ClientMaintenance.tsx` | autenticado |
| `/404` y fallback | `client/src/pages/NotFound.tsx` | público |

La vista de presupuesto individual que aparece comentada en `App.tsx` no debe considerarse activa.

## Autenticación

La autenticación vigente está implementada en `client/src/contexts/AuthContext.tsx` usando `@supabase/supabase-js`.

Funciones principales:

- `getSession` y `onAuthStateChange` para mantener la sesión.
- Registro con email, contraseña, nombre, empresa, confirmación de edad y captcha.
- Login con captcha opcional.
- Logout.
- Solicitud de recuperación de contraseña.
- Actualización de contraseña.
- Sesión de recuperación `PASSWORD_RECOVERY`.
- RPC `complete_registration_legal_requirements`.
- RPC `get_current_registration_status`.

El guard de navegación principal es `client/src/components/ClientRoute.tsx`. La autorización de datos no debe depender solo del guard React: debe permanecer protegida mediante RLS, RPC y Edge Functions.

## Mapa del frontend

```text
client/src/App.tsx                         rutas
client/src/main.tsx                        entrada React
client/src/contexts/AuthContext.tsx        sesión y auth Supabase
client/src/contexts/ThemeContext.tsx       tema
client/src/components/ClientRoute.tsx      protección de rutas
client/src/components/ProjectsList.tsx     listado de proyectos
client/src/components/invoices/InvoiceTable.tsx
client/src/pages/Auth.tsx
client/src/pages/ResetPassword.tsx
client/src/pages/ClientArea.tsx
client/src/pages/Quotations.tsx
client/src/pages/Billing.tsx
client/src/pages/DocumentsList.tsx
client/src/pages/Support.tsx
client/src/pages/ClientMaintenance.tsx
client/src/services/invoices.ts
client/src/types/invoice.ts
client/src/lib/supabase.ts
client/src/lib/legalDocuments.ts
client/src/components/ui/                  primitives reutilizables
client/src/index.css                        estilos globales
client/public/Images/                       imágenes y logos
client/public/Fonts/                        tipografías
```

## Backend

```text
server/_core/index.ts       arranque Express/Vite
server/_core/context.ts
server/_core/env.ts
server/_core/trpc.ts
server/_core/systemRouter.ts
server/routers.ts            router raíz
server/routers/admin.ts
server/routers/stripe.ts
server/lib/supabase.ts
shared/const.ts
shared/types.ts
shared/_core/errors.ts
```

El router raíz actual expone `system`, `admin` y `stripe`. No buscar la autenticación en un router local antiguo: el flujo principal usa Supabase Auth.

## Supabase y Stripe

```text
supabase/config.toml
supabase/functions/deno.json
supabase/functions/create-checkout-session/index.ts
supabase/functions/generate-project-scope-document/index.ts
supabase/functions/maintenance-stripe/index.ts
supabase/functions/modira-ai/index.ts
supabase/functions/process-account-deletion/index.ts
supabase/functions/set-invoice-document-hash/index.ts
supabase/functions/set-quotation-document-hash/index.ts
supabase/functions/stripe-webhook/index.ts
supabase/migrations/
```

Las migraciones numeradas contienen la evolución de perfiles, proyectos, presupuestos, facturas, documentos, mantenimiento, IA, permisos, gastos, tareas, nóminas, legal, firmas y endurecimiento de seguridad. No reordenar ni borrar migraciones aplicadas.

## Scripts de diagnóstico

```text
scripts/audit-supabase-schema.mjs
scripts/audit-db-compat.mjs
scripts/check-db.mjs
scripts/check-migration-db.mjs
scripts/test-db-conn.mjs
scripts/verify-migration-tables.mjs
scripts/backup-database.ps1
```

## Convenciones de seguridad

- No imprimir ni versionar `.env`.
- No poner secretos de Supabase, Stripe o Turnstile en el frontend.
- Validar permisos en RPC/RLS, no solo en componentes.
- Antes de cambiar pagos, revisar simultáneamente frontend, `server/routers/stripe.ts`, Edge Functions y migraciones relacionadas.
- Después de cambiar TypeScript, ejecutar `npm run check`; después de cambiar build/rutas, ejecutar también `npm run build`.
