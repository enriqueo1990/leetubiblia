import { createContext, useContext } from 'react'

// El movimiento que tiene que hacer Layout con su propia clase; 'none' si ya lo hizo
// NavMotion con las dos pantallas juntas, o si no hay nada que mover.
export const NavKindContext = createContext('none')
export const useNavKind = () => useContext(NavKindContext)
