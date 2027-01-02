import { lazy, Suspense } from 'react'
import { Routes, Route, Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Gate from './components/Gate.jsx'
import ProfilePrefSync from './components/ProfilePrefSync.jsx'
import LeaderIntentRedirect from './components/LeaderIntentRedirect.jsx'
import Layout from './components/Layout.jsx'
import RouteFallback from './components/RouteFallback.jsx'
import { usePreferences } from './lib/preferences.jsx'
import { importHoy, importOracion, importGrupos, importProgreso, importLecturas, importMaterialReader, importPlanReading, importGroupDetail } from './lib/routeImports.js'

// Arranque en «/»: el chunk de Hoy se pide YA, en paralelo con la sesión y el
// perfil, en vez de esperar a que el Gate deje pasar y recién ahí descubrirlo.
// Este módulo se evalúa al bajar PrivateRoot, antes de que AuthProvider monte.
if (typeof window !== 'undefined' && window.location.pathname === '/') importHoy().catch(() => {})

const Hoy = lazy(importHoy)
const Lecturas = lazy(importLecturas)
const Progreso = lazy(importProgreso)
const PlanDetail = lazy(() => import('./screens/PlanDetail.jsx'))
const Oracion = lazy(importOracion)
const OrarAhora = lazy(() => import('./screens/OrarAhora.jsx'))
const PrayerDetail = lazy(() => import('./screens/PrayerDetail.jsx'))
const Grupos = lazy(importGrupos)
const GroupDetail = lazy(importGroupDetail)
const GroupSettings = lazy(() => import('./screens/GroupSettings.jsx'))
const PlanReading = lazy(importPlanReading)
const Join = lazy(() => import('./screens/Join.jsx'))
const Ajustes = lazy(() => import('./screens/Ajustes.jsx'))
const Materiales = lazy(() => import('./screens/Materiales.jsx'))
const MaterialReader = lazy(importMaterialReader)
const Admin = lazy(() => import('./screens/Admin.jsx'))

function NotFound() {
  const { t } = usePreferences()
  return (
    <>
      <p className="text-row text-ink">{t('notFound.title')}</p>
      <Link to="/" className="btn btn-primary mt-6 inline-block px-8">
        {t('notFound.goHome')}
      </Link>
    </>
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
                element={
                  <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
                    <NotFound />
                  </div>
                }
              />
            </Route>
        </Routes>
      </Suspense>
    </Gate>
  )
}
