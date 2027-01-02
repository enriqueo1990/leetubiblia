import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { getPlans } from '../lib/db.js'
import { loadSecondReading } from '../lib/offlineReadings.js'
import { canAddSecondPlan, suggestedSecondPlans, secondPlanOf } from '../lib/secondPlan.js'
import { suggestedMaterials } from '../lib/libraryOffer.js'
import { getMaterial } from '../lib/materials.js'
import { saveShelf } from '../lib/shelfQueue.js'
import { durationLabel, planName } from '../lib/planLabels.js'
import planMinutes from '../data/planMinutes.json'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import BookCover from './BookCover.jsx'
import PlanCover from './PlanCover.jsx'
import InlineError from './InlineError.jsx'
import RetryError from './RetryError.jsx'
import SectionLabel from './SectionLabel.jsx'
import { SkeletonRows } from './Skeleton.jsx'

// «Sumar otra lectura»: pocas opciones, de la Biblia y de la Biblioteca, y cada una se
// suma con un toque sin salir de Hoy. El catálogo entero queda a un enlace.
// `onAdded(name)` corre con la hoja ya cerrada.
// `secondFinished`: el segundo plan ya se terminó, así que su lugar está libre.
// `from`: la pantalla que la abre, para el «volver» de los enlaces.
export default function AddReadingSheet({ onClose, onAdded, secondFinished = false, from: opener }) {
  const { user, profile, updateProfile } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  // Lo ofrecido se fija al abrir: la fila elegida no desaparece bajo el dedo.
  const [withPlans] = useState(() => secondFinished || canAddSecondPlan(profile))
  const [doneId] = useState(() => secondPlanOf(profile))
  const [materials] = useState(() => suggestedMaterials(profile, 4).map(getMaterial))
  const [plans, setPlans] = useState(null)
  const [plansFailed, setPlansFailed] = useState(false)
  const [saving, setSaving] = useState(null) // clave de la fila que se guarda
  const [failed, setFailed] = useState(null) // clave de la fila que no se guardó
  const from = opener ?? { to: '/', label: t('nav.hoy') }

  const loadPlans = useCallback(() => {
    setPlansFailed(false)
    getPlans()
      .then((all) => setPlans(suggestedSecondPlans(all.filter((p) => p.id !== doneId), profile?.active_plan_id)))
      .catch(() => setPlansFailed(true))
  }, [profile?.active_plan_id, doneId])
  useEffect(() => {
    if (withPlans) loadPlans()
  }, [withPlans, loadPlans])

  async function add(key, name, save) {
    if (saving || isClosing()) return
    setSaving(key)
    setFailed(null)
    const ok = await save().catch(() => false)
    setSaving(null)
    if (!ok) return setFailed(key)
    if (ok === 'finished') return
    close(() => {
      onClose()
      onAdded?.(name)
    })
  }

  async function savePlan(plan) {
    // Uno ya terminado no tendría nada para mostrar en Hoy: su ficha ofrece releerlo.
    const { day } = await loadSecondReading(user.id, plan.id)
    if (day == null) {
      close(() => navigate(`/planes/${plan.id}`, { state: { from } }))
      return 'finished'
    }
    const { error } = await updateProfile({ second_plan_id: plan.id })
    return !error
  }

  async function saveMaterial(slug) {
    const { ok } = await saveShelf({ uid: user?.id, profile, updateProfile, op: { type: 'add', slug } })
    return ok
  }

  const row = ({ key, name, meta, cover, save }) => (
    <li key={key} className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="w-[52px] shrink-0 max-[359px]:w-10" aria-hidden="true">{cover}</div>
        <div className="min-w-0 flex-1">
          <p className="text-row font-semibold leading-snug text-ink">{name}</p>
          <p className="mt-0.5 line-clamp-2 text-meta leading-snug text-ink-soft">{meta}</p>
        </div>
        <button
          type="button"
          onClick={() => add(key, name, save)}
          disabled={saving != null}
          aria-busy={saving === key}
          aria-label={`${t('planes.addConfirm')}: ${name}`}
          className="flex min-h-11 shrink-0 items-center rounded-full bg-accent-tint px-4 text-meta font-semibold text-accent-ink disabled:opacity-50"
        >
          {saving === key ? t('common.saving') : t('planes.addConfirm')}
        </button>
      </div>
      {failed === key && <InlineError message={t('common.saveError')} className="mt-2" />}
    </li>
  )
  const more = 'flex min-h-11 w-fit items-center text-meta font-semibold text-accent-ink'

  return (
    <Sheet title={t('addReading.title')} onCancel={onClose} closeRef={closeRef} locked={saving != null}>
      <p className="text-body leading-snug text-ink-soft">{t(withPlans ? 'addReading.text' : 'addReading.textLibrary')}</p>
      {withPlans && (
        <section className="mt-5">
          <SectionLabel>{t('addReading.bible')}</SectionLabel>
          {plansFailed ? (
            <RetryError message={t('planes.loadError')} onRetry={loadPlans} />
          ) : plans === null ? (
            <SkeletonRows count={4} twoLine />
          ) : (
            <ul className="card divide-y divide-hairline">
              {plans.map((plan) =>
                row({
                  key: `plan-${plan.id}`,
                  name: planName(t, plan),
                  meta: [
                    durationLabel(t, plan.duration_days),
                    planMinutes[plan.slug] ? t('planes.minutesPerDay', { n: planMinutes[plan.slug] }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  cover: <PlanCover plan={plan} mark />,
                  save: () => savePlan(plan),
                })
              )}
            </ul>
          )}
          <Link to="/lecturas#elegir" state={{ from }} className={more}>{t('addReading.allPlans')} ›</Link>
        </section>
      )}
      <section className="mt-5">
        <SectionLabel>{t('addReading.library')}</SectionLabel>
        {materials.length > 0 && (
          <ul className="card divide-y divide-hairline">
            {materials.map((m) =>
              row({
                key: m.slug,
                name: m.shortName ?? m.name,
                meta: `${t(`library.count.${m.unit ?? 'question'}`, { count: m.total })}${locale !== 'es' ? ` · ${t('materiales.inSpanish')}` : ''}`,
                cover: <BookCover slug={m.slug} size="mark" />,
                save: () => saveMaterial(m.slug),
              })
            )}
          </ul>
        )}
        <Link to="/materiales" state={{ from }} className={more}>{t('library.cardCta')} ›</Link>
      </section>
    </Sheet>
  )
}
