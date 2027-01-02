import UserAvatar from '../../components/UserAvatar.jsx'
import { CheckIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// Cinco por renglón en el celular. Antes de leer, uno solo: el botón de marcar queda a la vista.
const MAX_BEFORE = 5
const MAX_AFTER = 10

// Quiénes ya leyeron hoy, con su cara: que se vea que van leyendo juntos.
//
// Solo lo positivo. Nunca se nombra ni se cuenta a quien falta: el servidor tampoco lo manda,
// y quien no aparece puede no haber leído o no compartirlo.
//
//   readers   las OTRAS personas que leyeron y lo comparten; null: no se sabe, y no se dice nada
//   me        mi perfil si ya leí, o null
//   total     cuántas personas son
//   names     se está marcando: cada cara lleva nombre y se corre a su lugar
export default function GroupReaders({ readers, me, total, iShare, onAskShare, justRead = false, names = false }) {
  const { t } = usePreferences()

  // Es recíproco: sin compartir la mía no veo la de nadie.
  if (!iShare) {
    return (
      <button type="button" onClick={onAskShare} className="flex min-h-11 items-center text-left text-row font-semibold leading-snug text-accent-ink">
        {t('groupDetail.seeWhoRead')}
      </button>
    )
  }
  if (!readers) return null

  const vt = (n) => (names ? { viewTransitionName: n } : undefined)
  const people = me ? [{ ...me, user_id: 'me', name: t('groupDetail.you') }, ...readers] : readers
  const max = me ? MAX_AFTER : MAX_BEFORE
  const shown = people.slice(0, people.length > max ? max - 1 : max)
  const rest = people.length - shown.length
  const title =
    people.length === total
      ? t('groupDetail.allRead')
      : me && readers.length > 0
        ? t('groupDetail.weAlreadyRead')
        : t('groupDetail.theyRead', { count: readers.length })

  return (
    <div role="status">
      {readers.length > 0 && <p style={vt('group-title')} className="w-fit text-row font-semibold leading-snug text-ink">{title}</p>}
      {people.length > 0 && (
        <ul className={`-mx-1 flex flex-wrap gap-y-3 ${readers.length > 0 ? 'mt-3' : ''}`}>
          {shown.map((p) => {
            const name = p.name ?? p.display_name?.trim().split(/\s+/)[0] ?? t('common.someone')
            return (
              <li key={p.user_id} style={vt(`face-${p.user_id}`)} className={`flex w-1/5 max-w-[66px] flex-col items-center gap-1.5 ${p.user_id === 'me' && justRead ? 'pop-in' : ''}`}>
                <span className="relative">
                  <UserAvatar name={p.display_name ?? name} url={p.avatar_url} size={52} />
                  <span
                    className="absolute -bottom-0.5 -right-1 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-accent-action text-on-accent ring-2 ring-[var(--bg-app)]"
                    aria-hidden="true"
                  >
                    <CheckIcon size={13} strokeWidth={3.2} draw={p.user_id === 'me' && justRead} />
                  </span>
                </span>
                <span className="w-full truncate px-1 text-center text-meta text-ink">{name}</span>
              </li>
            )
          })}
          {rest > 0 && (
            <li className="flex w-1/5 max-w-[66px] flex-col items-center gap-1.5">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-accent-tint text-callout font-semibold text-accent-ink">+{rest}</span>
              <span className="text-meta text-ink">{t('groupDetail.moreReaders')}</span>
            </li>
          )}
        </ul>
      )}
      {readers.length === 0 && (
        <p className={`text-body leading-snug text-ink-soft ${me ? 'mt-2.5' : ''}`}>{t(me ? 'groupDetail.whenOthersRead' : 'groupDetail.whenSomeoneReads')}</p>
      )}
    </div>
  )
}
