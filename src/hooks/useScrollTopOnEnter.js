import { useLayoutEffect } from 'react'
import { useNavigationType } from 'react-router-dom'

// Entrar a la pantalla desde arriba. El navegador deja el scroll de la pantalla
// anterior al seguir un enlace; con «atrás» lo restaura él, y ahí no se toca.
export function useScrollTopOnEnter(enabled = true) {
  const type = useNavigationType()
  useLayoutEffect(() => {
    if (enabled && type !== 'POP') window.scrollTo(0, 0)
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
