import { useCallback, useEffect, useState } from 'react'
import { isPersonalDataClosed } from '../lib/personalData.js'
import { placeOf, readPlaceIn, savePlaceIn } from '../lib/readingPlace.js'

const NOTICE_MS = 8000
// Cuánto aire queda arriba del renglón al volver.
const ROOM = 72

const parasIn = (root) => [...(root?.querySelectorAll('.book-text > *') ?? [])]

// Recuerda el lugar dentro de la lectura `n` y vuelve ahí al abrirla. `restore()` lo
// intenta y dice si había dónde; `resumed`: recién se volvió (para avisarlo).
// `on`: false mientras no hay un texto que seguir.
export function useReadingPlace({ root, uid, slug, n, on }) {
  const [resumed, setResumed] = useState(false)

  useEffect(() => {
    if (!on || !uid) return
    let timer = null
    const save = () => {
      timer = null
      if (isPersonalDataClosed(uid) || !root.current) return
      const paras = parasIn(root.current).map((el) => {
        const r = el.getBoundingClientRect()
        return { top: r.top - ROOM, bottom: r.bottom - ROOM }
      })
      // Con el texto ya pasado (citas, botón), el último lugar sigue valiendo.
      if (paras.length && paras.at(-1).bottom > 0) savePlaceIn(uid, slug, n, placeOf(paras))
    }
    const onScroll = () => {
      timer ??= setTimeout(save, 250)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timer)
    }
  }, [root, uid, slug, n, on])

  useEffect(() => {
    if (!resumed) return
    const timer = setTimeout(() => setResumed(false), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [resumed])

  const restore = useCallback(() => {
    const saved = uid && readPlaceIn(uid, slug, n)
    const el = saved && parasIn(root.current)[saved.p]
    if (!el) return false
    const r = el.getBoundingClientRect()
    window.scrollTo(0, window.scrollY + r.top + r.height * saved.part - ROOM)
    setResumed(true)
    return true
  }, [root, uid, slug, n])

  const forget = useCallback(() => {
    setResumed(false)
    if (uid) savePlaceIn(uid, slug, n, null)
  }, [uid, slug, n])

  return { resumed, restore, forget }
}
