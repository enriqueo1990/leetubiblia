import { usePreferences } from '../lib/preferences.jsx'
import { planName } from '../lib/planLabels.js'
import { planTheme } from '../lib/planTheme.js'
import BookCover from './BookCover.jsx'

// La tapa de un plan. `mark`: solo el color y el emblema, para las filas, donde el
// nombre ya está al lado.
export default function PlanCover({ plan, mark = false, className = '' }) {
  const { t } = usePreferences()
  return (
    <div aria-hidden="true" className={`shrink-0 ${className}`}>
      <BookCover size={mark ? 'mark' : 'sm'} theme={{ ...planTheme(plan?.slug), title: planName(t, plan) }} />
    </div>
  )
}
