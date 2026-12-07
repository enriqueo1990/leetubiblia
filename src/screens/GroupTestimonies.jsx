import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { CheckIcon } from '../components/icons.jsx'
import BackLink from '../components/BackLink.jsx'
import { getGroup, getGroupTestimonies } from '../lib/db.js'
import RetryError from '../components/RetryError.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useAuth } from '../lib/auth.jsx'
import TestimonyReactions from '../components/TestimonyReactions.jsx'
import { fmtDate } from '../i18n/dates.js'

// Testimonios del grupo (Fase 2, F2-C): oraciones respondidas que el autor
// eligió compartir. Solo lectura, ordenadas de la más reciente a la más vieja.

const PAGE = 30

export default function GroupTestimonies() {
  const { id } = useParams()
  const { t, locale } = usePreferences()
  const { user } = useAuth()
  const fmtD = (iso) => (iso ? fmtDate(iso, locale, { day: 'numeric', month: 'short' }) : '')
  const [group, setGroup] = useState(null)
  const [items, setItems] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [g, list] = await Promise.all([
        getGroup(Number(id)),
        getGroupTestimonies(Number(id), user?.id, { limit: PAGE }),
      ])
      setGroup(g)
      setItems(list)
      setHasMore(list.length === PAGE)
    } catch {
      setError(t('groupTestimonies.loadError'))
    }
  }, [id, t, user?.id])

  useEffect(() => {
    load()
  }, [load])

  async function loadMore() {
    if (!items?.length) return
    try {
      const before = items[items.length - 1].answered_at
      const more = await getGroupTestimonies(Number(id), user?.id, { limit: PAGE, before })
      setItems((prev) => [...prev, ...more])
      setHasMore(more.length === PAGE)
    } catch {
      /* dejamos lo ya cargado */
    }
  }

  return (
    <div className="pt-2">
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />

      <h1 className="mt-3 text-[1.875rem] font-bold tracking-tight text-ink">{t('groupDetail.testimonies')}</h1>
      <p className="mt-1 text-[0.9375rem] text-ink-soft">{t('groupTestimonies.subtitle')}</p>

      {error && <RetryError message={error} onRetry={load} />}
      {!error && items === null && <div className="mt-5"><SkeletonCards count={3} /></div>}
      {items?.length === 0 && (
        <EmptyState
          icon={<CheckIcon size={30} strokeWidth={2.2} />}
          text={t('groupTestimonies.empty')}
        />
      )}

      <ul className="mt-5 space-y-3">
        {items?.map((item) => (
          <li key={item.id} className="card p-[18px]">
            <div className="flex items-center gap-1.5 text-[0.75rem] font-semibold uppercase tracking-wide text-accent-ink">
              <CheckIcon size={13} strokeWidth={2.4} />
              {t('oracion.answeredOn', { date: fmtD(item.answered_at) })}
            </div>
            <p className="mt-2.5 text-[1.125rem] font-semibold tracking-tight text-ink">{item.title}</p>
            {item.testimony && (
              <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink">«{item.testimony}»</p>
            )}
            <p className="mt-3 text-[0.8125rem] font-medium text-ink-soft">{item.author_name ?? t('common.someone')}</p>
            <TestimonyReactions prayerId={item.id} initial={item.reactions} isAuthor={item.user_id === user?.id} />
          </li>
        ))}
      </ul>

      {hasMore && (
        <button
          type="button"
          onClick={loadMore}
          className="mt-3 min-h-11 w-full text-center text-[0.875rem] font-semibold"
          style={{ color: 'var(--accent-ink)' }}
        >
          {t('common.loadMore')}
        </button>
      )}
    </div>
  )
}
