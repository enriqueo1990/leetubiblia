import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'

import { CheckIcon } from '../components/icons.jsx'
import BackLink from '../components/BackLink.jsx'
import { getGroup, getGroupTestimonies } from '../lib/db.js'
import RetryError from '../components/RetryError.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { mergePage, nextPage } from '../lib/loadMore.js'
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
  // El año, solo si no es el actual.
  const fmtD = (iso) => {
    if (!iso) return ''
    const otherYear = new Date(iso).getFullYear() !== new Date().getFullYear()
    return fmtDate(iso, locale, { day: 'numeric', month: 'short', ...(otherYear ? { year: 'numeric' } : {}) })
  }
  const [group, setGroup] = useState(null)
  const [items, setItems] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState(null)
  const [more, setMore] = useState(null) // null | 'loading' | 'error' (Cargar más)
  const run = useRef(0) // cada carga desde cero invalida la página en camino
  const paging = useRef(false) // una sola página por vez

  const load = useCallback(async () => {
    const mine = ++run.current
    paging.current = false
    setMore(null)
    setError(null)
    try {
      const [g, list] = await Promise.all([
        getGroup(Number(id)),
        getGroupTestimonies(Number(id), user?.id, { limit: PAGE }),
      ])
      if (mine !== run.current) return
      setGroup(g)
      setItems(list)
      setHasMore(list.length === PAGE)
    } catch {
      if (mine === run.current) setError(t('groupTestimonies.loadError'))
    }
  }, [id, t, user?.id])

  useEffect(() => {
    load()
  }, [load])

  async function loadMore() {
    if (!items?.length || paging.current) return
    const mine = run.current
    paging.current = true
    setMore('loading')
    try {
      const page = nextPage(items, 'answered_at', PAGE)
      const rows = await getGroupTestimonies(Number(id), user?.id, page)
      if (mine !== run.current) return
      setItems((prev) => mergePage(prev, rows, page.limit).list)
      setHasMore(mergePage(items, rows, page.limit).hasMore)
      setMore(null)
    } catch {
      // Lo ya cargado queda; el aviso con «Reintentar» va donde estaba el botón.
      if (mine === run.current) setMore('error')
    } finally {
      if (mine === run.current) paging.current = false
    }
  }

  return (
    <div className="pt-2">
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('groupDetail.testimonies')}</h1>
      <p className="mt-1 text-body text-ink-soft">{t('groupTestimonies.subtitle')}</p>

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
            <div className="flex items-center gap-1.5 eyebrow text-accent-ink">
              <CheckIcon size={13} strokeWidth={2.4} />
              {t('oracion.answeredOn', { date: fmtD(item.answered_at) })}
            </div>
            <p className="mt-2.5 text-row font-semibold tracking-tight text-ink">{item.title}</p>
            {item.testimony && (
              <p className="mt-2.5 text-body leading-relaxed text-ink">«{item.testimony}»</p>
            )}
            <p className="mt-3 text-label font-medium text-ink-soft">{item.author_name ?? t('common.someone')}</p>
            <TestimonyReactions prayerId={item.id} initial={item.reactions} isAuthor={item.user_id === user?.id} />
          </li>
        ))}
      </ul>

      {hasMore && (more === 'error' ? (
        <RetryError message={t('common.loadMoreError')} onRetry={loadMore} />
      ) : (
        <button
          type="button"
          onClick={loadMore}
          aria-busy={more === 'loading'}
          className="text-action mt-3 text-accent-ink"
        >
          {more === 'loading' ? t('common.loading') : t('common.loadMore')}
        </button>
      ))}
    </div>
  )
}
