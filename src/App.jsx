import { lazy, Suspense, useState } from 'react'
import { Routes, Route, Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Gate from './components/Gate.jsx'
import ProfilePrefSync from './components/ProfilePrefSync.jsx'
import LeaderIntentRedirect from './components/LeaderIntentRedirect.jsx'
import Layout from './components/Layout.jsx'
import RouteFallback from './components/RouteFallback.jsx'
import { usePreferences } from './lib/preferences.jsx'
import * as routes from './lib/routeImports.js'
import NavMotion from './components/NavMotion.jsx'

// Arranque en «/»: el chunk de Hoy se pide YA, en paralelo con la sesión y el
// perfil, en vez de esperar a que el Gate deje pasar y recién ahí descubrirlo.
// Este módulo se evalúa al bajar PrivateRoot, antes de que AuthProvider monte.
if (typeof window !== 'undefined' && window.location.pathname === '/') routes.importHoy().catch(() => {})

// Una pantalla ya bajada se pinta en el acto; lazy() la haría esperar un turno y mostraría
// el esqueleto. Lo que se eligió al montar no cambia: cambiarlo la volvería a montar.
function screen(load) {
  const Later = lazy(load)
  return function Screen() {
    const [Shown] = useState(() => load.module?.default ?? Later)
    return <Shown />
  }
}

const Hoy = screen(routes.importHoy)
const Lecturas = screen(routes.importLecturas)
const Progreso = screen(routes.importProgreso)
const PlanDetail = screen(routes.importPlanDetail)
const Oracion = screen(routes.importOracion)
const OrarAhora = screen(routes.importOrarAhora)
const PrayerDetail = screen(routes.importPrayerDetail)
const Grupos = screen(routes.importGrupos)
const GroupDetail = screen(routes.importGroupDetail)
const GroupSettings = screen(routes.importGroupSettings)
const PlanReading = screen(routes.importPlanReading)
const Join = screen(routes.importJoin)
const Ajustes = screen(routes.importAjustes)
const Materiales = screen(routes.importMateriales)
const MaterialReader = screen(routes.importMaterialReader)
const Admin = lazy(() => import('./screens/Admin.jsx'))

function NotFound() {
  const { t } = usePreferences()
  return (
    <div className="pt-2">
      <h1 className="text-balance text-screen font-bold tracking-tight text-ink">{t('notFound.title')}</h1>
      <p className="mt-2 text-row leading-snug text-ink-soft">{t('notFound.text')}</p>
      <Link to="/" className="btn btn-primary btn-start mt-6 block">
        {t('notFound.goHome')}
      </Link>
    </div>
  )
}

function ToPlans() {
  const { search, state } = useLocation()
  return <Navigate to={`/lecturas${search}#elegir`} state={state} replace />
}

function ToGroup({ page = '' }) {
  const { id } = useParams()
  return <Navigate to={`/grupos/${id}${page}`} replace />
}

// Gate decide onboarding vs app. Una vez dentro, las rutas con tab bar/sidebar.
// Este Suspense cubre lo que vive fuera del Layout (Admin); las pantallas con tab
// bar tienen el suyo dentro de Layout, para que la barra no desaparezca mientras
// baja una pantalla.
export default function App() {
  return (
    <Gate>
      <ProfilePrefSync />
      <LeaderIntentRedirect />
      <NavMotion>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
            {/* Panel privado del dueño: fuera del Layout (sin tab bar), por URL directa. */}
            <Route path="admin" element={<Admin />} />
            <Route element={<Layout />}>
              <Route index element={<Hoy />} />
              <Route path="lecturas" element={<Lecturas />} />
              {/* Ruta vieja de "Ver todas": ahora vive en el hub de Lecturas. */}
              <Route path="hoy/lecturas" element={<Navigate to="/lecturas" replace />} />
              <Route path="progreso" element={<Progreso />} />
              {/* Tu recorrido vive adentro de Progreso (2026-12-23). */}
              <Route path="recorrido" element={<Navigate to="/progreso" replace />} />
              {/* Los planes se eligen en Lecturas (2027-01-01). */}
              <Route path="planes" element={<ToPlans />} />
              <Route path="planes/:id" element={<PlanDetail />} />
              <Route path="planes/:id/lectura" element={<PlanReading />} />
              <Route path="oracion" element={<Oracion />} />
              <Route path="orar" element={<OrarAhora />} />
              <Route path="oracion/:id" element={<PrayerDetail />} />
              <Route path="grupos" element={<Grupos />} />
              <Route path="grupos/:id" element={<GroupDetail />} />
              <Route path="grupos/:id/ajustes" element={<GroupSettings />} />
              {/* Personas, agradecimientos y lectura del grupo: todo en su sala (2027-01-01). */}
              <Route path="grupos/:id/administrar" element={<ToGroup page="/ajustes" />} />
              <Route path="grupos/:id/personas" element={<ToGroup page="/ajustes" />} />
              <Route path="grupos/:id/*" element={<ToGroup />} />
              <Route path="join" element={<Join />} />
              <Route path="ajustes" element={<Ajustes />} />
              <Route path="ajustes/:section" element={<Ajustes />} />
              <Route path="materiales" element={<Materiales />} />
              <Route path="materiales/:slug" element={<MaterialReader />} />
              <Route
                path="*"
                element={<NotFound />}
              />
            </Route>
        </Routes>
      </Suspense>
      </NavMotion>
    </Gate>
  )
}
