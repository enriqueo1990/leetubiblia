import test from 'node:test'
import assert from 'node:assert/strict'
import { createBackStack } from '../src/hooks/useBackClose.js'

// Navegador falso: «atrás» le avisa al vigía vivo; si no hay, sale de la pantalla.
function browser() {
  const b = { live: [], left: 0 }
  const { add } = createBackStack(() => {
    const w = { destroy: () => b.live.splice(b.live.indexOf(w), 1) }
    b.live.push(w)
    return w
  })
  b.add = add
  b.back = () => {
    const w = b.live.pop()
    if (w) w.onclose()
    else b.left++
  }
  return b
}

test('«atrás» atiende solo lo de más arriba y vuelve a quedar atento', () => {
  const b = browser()
  const log = []
  const closeSheet = b.add(() => log.push('hoja'))
  const closeDialog = b.add(() => log.push('pregunta'))
  b.back()
  closeDialog()
  b.back()
  b.back()
  assert.deepEqual(log, ['pregunta', 'hoja', 'hoja'])
  assert.equal(b.live.length, 1)
  closeSheet()
  assert.equal(b.live.length, 0)
  b.back()
  assert.equal(b.left, 1) // sin nada abierto, «atrás» es del navegador
})

test('la pregunta que abre el propio «atrás» queda arriba', () => {
  const b = browser()
  const log = []
  let closeDialog
  b.add(() => {
    log.push('hoja')
    closeDialog = b.add(() => {
      log.push('pregunta')
      closeDialog()
    })
  })
  b.back()
  b.back()
  assert.deepEqual(log, ['hoja', 'pregunta'])
  assert.equal(b.live.length, 1)
})

test('montar dos veces (StrictMode) o relevar una hoja no deja vigías de más', () => {
  const b = browser()
  b.add(() => {})()
  const close = b.add(() => {})
  close()
  close()
  const other = b.add(() => {})
  assert.equal(b.live.length, 1)
  other()
  assert.equal(b.live.length, 0)
})

test('sin CloseWatcher no hace nada', () => {
  const { add, isOpen } = createBackStack(() => null)
  const close = add(() => {})
  assert.equal(isOpen(), true)
  close()
  assert.equal(isOpen(), false)
})
