import { useId, useState } from 'react'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import ShareImageSheet from './ShareImageSheet.jsx'
import { ShareIcon } from './icons.jsx'
import { inputStyle } from './formStyles.js'
import { usePreferences } from '../lib/preferences.jsx'
import { shareCover } from '../lib/coverImage.js'
import { shareOrDownload, shareUrl } from '../lib/canvasKit.js'
import InlineError from './InlineError.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'

// Hoja para anotar/editar la reflexión del día ("¿Qué te habló hoy?"). Feature 1.
// Componente presentacional: la persistencia (db.js) la cablea el contenedor.
// editable=false → la nota quedó sellada (día pasado): solo lectura.
//
// Mismo lenguaje que las tarjetas de Mi camino: la nota primero, la metadata
// (fecha opcional · día · plan) como pie en gris, sin mayúsculas ni acento.
//
// shareData ({ spine, number, sub, quote, filename }, opcional): habilita
// compartir la nota como imagen con el mismo compositor de los materiales (la
// portada en la paleta de la marca, o Papel; formato; firma leetubiblia.com). Solo cuando la nota mostrada está guardada
// tal cual (nunca se comparte texto que no quedó en el diario).
//
// Guardar y borrar: `onSave(body)` / `onDelete()` persisten y actualizan el
// estado del dueño, pero NO desmontan la hoja; si se resuelven, la hoja se va
// con su salida y después llama a `onClose`. Si fallan (lanzan), queda abierta
// con el error.
export default function ReflectionSheet({
  planName,
  dayNumber,
  dateLabel,
  initialBody: initialBodyProp = '',
  editable = true,
  shareData: shareDataProp = null,
  onClose,
  onSave,
  onDelete,
}) {
  const { t } = usePreferences()
  const [body, setBody] = useState(initialBodyProp)
  const [shareOpen, setShareOpen] = useState(false)
  // Foto fija de shareData al abrir el compositor: el padre arma un objeto nuevo en
  // cada render y, si ShareImageSheet lo viera cambiar, descartaría el video ya
  // preparado (ver F6-01). Mismo patrón que `shareSnap` en MaterialReader.
  const [snap, setSnap] = useState(null)
  const [sharing, setSharing] = useState(false)
  const [shareError, setShareError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [closeRef, close, isClosing] = useSheetCloseRef()
  // Foto de lo guardado al tocar Guardar/Eliminar. El dueño actualiza su estado
  // en onSave/onDelete (la nota nueva, o ninguna), y eso llega como props nuevas
  // mientras la hoja todavía se está yendo: sin la foto, el pie cambiaría en
  // plena salida (aparece «Compartir», se va «Eliminar», la hoja se encoge).
  const [frozen, setFrozen] = useState(null)
  const initialBody = frozen ? frozen.initialBody : initialBodyProp
  const shareData = frozen ? frozen.shareData : shareDataProp
  const dirty = editable && body.trim() !== initialBody.trim()
  const canSave = editable && body.trim().length > 0 && dirty && !saving && !deleting
  // Hay nota guardada y se puede compartir; pero solo lo que se ve es exactamente
  // lo guardado. Con cambios sin guardar la fila queda, deshabilitada y con el motivo
  // a la vista (si se esfumara, la hoja se encogería mientras se escribe).
  const hasShare = !!shareData && !!initialBody
  const canShare = hasShare && !dirty
  const shareHintId = useId()
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

  async function handleShare(variant, format) {
    if (sharing || !snap) return
    setShareOpen(false)
    setSharing(true)
    setShareError(false)
    try {
      await shareCover({ ...snap, variant, format, text: t('shareImage.fromApp', { url: shareUrl('nota') }) })
    } catch {
      setShareError(true)
    } finally {
      setSharing(false)
    }
  }

  async function handleShareVideo(blob) {
    setShareOpen(false)
    setShareError(false)
    try {
      await shareOrDownload(
        [{ blob, filename: (snap.filename ?? 'mi-nota.png').replace(/\.png$/, '-historia.mp4') }],
        t('shareImage.fromApp', { url: shareUrl('nota') }),
      )
    } catch {
      setShareError(true)
    }
  }

  async function handleSave() {
    // isClosing: ya se guardó y la hoja se está yendo; otro Enter no re-guarda.
    if (!canSave || !onSave || isClosing()) return
    setSaving(true)
    setSaveError(false)
    setFrozen({ initialBody, shareData })
    try {
      await onSave(body.trim())
      // «Guardando…» queda hasta que la hoja se fue: no vuelve a «Guardar».
      close(onClose)
    } catch {
      setSaveError(true)
      setFrozen(null)
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!onDelete || deleting || saving || isClosing()) return
    setDeleting(true)
    setDeleteError(false)
    setFrozen({ initialBody, shareData })
    try {
      await onDelete()
      // El diálogo se desvanece y la hoja baja a la vez.
      setConfirmDelete(false)
      close(onClose)
    } catch {
      setDeleteError(true)
      setFrozen(null)
      setDeleting(false)
    }
  }

  // El compositor reemplaza a la hoja de la nota (nunca dos sheets apilados);
  // cancelar o compartir vuelve a la nota. Compartir es un relevo directo
  // (closeOnShare=false, setShareOpen(false) en el mismo toque): el velo queda
  // quieto y entra la nota, en vez de bajar el compositor, apagar el velo y
  // volver a subirlo (ver «Relevo» en Sheet).
  if (shareOpen && snap) {
    return (
      <ShareImageSheet
        data={snap}
        onShare={handleShare}
        onShareVideo={handleShareVideo}
        onCancel={() => setShareOpen(false)}
        closeOnShare={false}
      />
    )
  }

  const shareButton = hasShare && (
    <>
      <button
        type="button"
        onClick={() => {
          setSnap(shareData)
          setShareOpen(true)
        }}
        disabled={!canShare || sharing}
        aria-describedby={dirty ? shareHintId : undefined}
        className="flex min-h-11 w-full items-center justify-center gap-2 text-meta font-semibold disabled:opacity-50 text-accent-ink"
      >
        <ShareIcon size={16} /> {t('reflectionSheet.shareImage')}
      </button>
      {dirty && (
        <p id={shareHintId} className="text-center text-caption text-ink-soft">
          {t('reflectionSheet.shareNeedsSave')}
        </p>
      )}
    </>
  )

  return (
    <>
    <Sheet
      title={editable ? t('reflectionSheet.titleEdit') : t('reflectionSheet.titleView')}
      plain={!editable}
      dirty={dirty}
      onCancel={onClose}
      closeRef={closeRef}
      footer={
        editable ? (
          <>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSave}
              className="btn btn-primary"
              style={{ opacity: canSave ? 1 : 0.5 }}
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
            {shareButton && <div className="mt-1">{shareButton}</div>}
          </>
        ) : (
          shareButton || null
        )
      }
    >
      {editable ? (
        <>
          <p className="text-label text-ink-soft">
            {[cap(dateLabel), t('planes.dayN', { n: dayNumber }), planName].filter(Boolean).join(' · ')}
          </p>
          <textarea
            autoFocus
            value={body}
            disabled={saving}
            onChange={(e) => {
              setBody(e.target.value)
              setSaveError(false)
            }}
            maxLength={1000}
            rows={4}
            placeholder={t('reflectionSheet.placeholder')}
            aria-label={t('reflectionSheet.titleEdit')}
            className="mt-3 w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
            style={inputStyle}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-caption text-ink-soft">
              {t('reflectionSheet.editHint')}
            </p>
            {initialBody && onDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={deleting || saving}
                className="inline-flex min-h-11 shrink-0 items-center px-2 text-label font-medium disabled:opacity-50 text-danger"
              >
                {deleting ? t('common.deleting') : t('ajustes.eliminar')}
              </button>
            )}
          </div>
          {saveError && (
            <p className="mt-2 text-label text-danger" role="alert">
              {t('common.saveError')}
            </p>
          )}
          {shareError && (
            <p className="mt-1 text-caption text-danger" role="alert">
              {t('hoy.imageError')}
            </p>
          )}
        </>
      ) : (
        /* Estampita: la nota al centro, fecha y día como pie, firma de la app.
           Pensada para que una captura se comparta tal cual (sin plan ni avisos). */
        <div className="pb-4 pt-6 text-center">
          <p className="text-section leading-relaxed text-ink">{initialBody}</p>
          <p className="mt-5 text-label text-ink-soft">
            {[cap(dateLabel), t('planes.dayN', { n: dayNumber })].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-9 text-caption font-medium">
            <span aria-hidden="true" className="text-accent-ink">✦ </span>
            <span className="text-ink-soft" style={{ opacity: 0.8 }}>Lee Tu Biblia</span>
          </p>
          {shareError && <InlineError message={t('hoy.imageError')} className="mt-3" />}
        </div>
      )}
    </Sheet>
    {confirmDelete && (
      <ConfirmDialog
        danger
        title={t('reflectionSheet.confirmDeleteTitle')}
        message={t('prayerSheet.confirmDeleteMsg')}
        confirmLabel={t('ajustes.eliminar')}
        busy={deleting}
        error={deleteError ? t('common.deleteError') : null}
        onConfirm={handleDelete}
        onCancel={() => {
          if (deleting) return
          setConfirmDelete(false)
          setDeleteError(false)
        }}
      />
    )}
    </>
  )
}
