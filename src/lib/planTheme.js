// La tapa de cada plan: un color y un emblema (coverMotifs.js), como los libros de la
// Biblioteca, para reconocerlo de un vistazo en Planes, Lecturas y Progreso.
const INK = '#FFF9EF'
const SOFT = 'rgba(255,249,239,.72)'
const theme = (c, spine, motif, acc = '#F6D98C') => ({ c, spine, motif, acc, ink: INK, soft: SOFT, kind: null })

const THEMES = {
  marcos: theme('#B4452C', '#913521', 'sunrise', '#FFDDB8'),
  'primeros-pasos': theme('#274B8E', '#1D3A70', 'wicketGate'),
  evangelios: theme('#1F6F78', '#17565D', 'chiRho'),
  proverbios: theme('#1D6A5A', '#155145', 'lamp'),
  'semana-santa': theme('#7A2E45', '#5E2235', 'breadCup', '#F3CFA0'),
  adviento: theme('#2B3156', '#1F2442', 'moon'),
  mcheyne: theme('#3D5567', '#2D4151', 'quill', '#EDBE8F'),
  cronologico: theme('#7B4A22', '#603817', 'tablets', '#FFE0AE'),
  'at-nt': theme('#4A3B6B', '#382C52', 'storybook', '#F3CFA0'),
  beginning: theme('#2C6A8C', '#21526D', 'waters', '#FBE3A6'),
  'nt-24-week': theme('#3F5A3A', '#2F452B', 'anchor', '#F2E0A0'),
  '40-dias-con-dios': theme('#5A3A78', '#452B5E', 'mountains', '#F3CFA0'),
  'bcp-daily-office': theme('#1B2944', '#121D33', 'gothicArch', '#E6C66E'),
}

// Un plan nuevo, todavía sin tapa propia: el azul de la app, sin emblema.
export const planTheme = (slug) => THEMES[slug] ?? theme('#2460B4', '#1C4D91', null)
