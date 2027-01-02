// Las ilustraciones de «¿Quién es Jesús?»: la misma mano que las tapas (coverArt.js), en
// apaisado. Formas planas y grandes, colores vivos, sin línea fina y sin figuras humanas: a
// Jesús no se lo dibuja. Caja de 390×320; arriba (0 a 100) va la barra de la página. El suelo
// se sale de la caja a los costados, para una ventana ancha, y es del color donde sigue el
// texto: la página nace del dibujo.
const SUN = '#F5B83D'
const CREAM = '#FFF4DF'
const CORAL = '#EE6C4D'
const ROSE = '#F8CBC4'
const NIGHT = '#15264F'

const shape = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`
const dot = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`
const line = (d, stroke, width) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const star = (x, y, s, fill) => `<path d="M${x} ${y - s}l${s * 0.2} ${s * 0.8} ${s * 0.8} ${s * 0.2}-${s * 0.8} ${s * 0.2}-${s * 0.2} ${s * 0.8}-${s * 0.2}-${s * 0.8}-${s * 0.8}-${s * 0.2} ${s * 0.8}-${s * 0.2}z" fill="${fill}"/>`
// Lo que aparece de a poco al entrar (ver .gospel-rise).
const rise = (inner) => `<g class="gospel-rise">${inner}</g>`
// Una loma de lado a lado: pasa por `l` a la izquierda, `m` en el medio y `r` a la derecha.
const hill = (l, m, r, fill) => shape(`M-1400 ${l}H-60C40 ${l} 90 ${m} 195 ${m}S350 ${r} 450 ${r}H1800V420H-1400z`, fill)
const ground = (l, m, r) => hill(l, m, r, 'var(--cover)')

export const GOSPEL_ART = {
  // El camino hacia la luz.
  path: () =>
    rise(dot(250, 196, 66, SUN)) +
    hill(236, 196, 226, '#3F86CF') +
    shape('M206 196C262 206 276 218 222 232 150 250 120 262 142 330H262C214 292 232 268 270 250 326 222 296 198 214 196z', CREAM) +
    shape('M-1400 262H-60C10 262 60 268 110 300 124 309 136 318 146 330H-1400zM1800 250H450C380 250 320 262 282 284 262 296 254 312 258 330H1800z', 'var(--cover)') +
    ground(312, 300, 312) +
    star(92, 140, 13, CREAM) + dot(140, 176, 3, CREAM) + dot(52, 190, 3, CREAM) + dot(338, 128, 3.5, CREAM),

  // La creación: el sol, el mar, la loma y un árbol con fruta.
  creation: () =>
    rise(dot(112, 190, 58, SUN)) +
    shape('M-1400 222H1800V330H-1400z', '#3FB0BC') +
    line('M52 240H118M84 256H170M10 262H44', CREAM, 6) +
    hill(330, 262, 214, '#2FA37D') +
    shape('M276 176h20v74h-20z', NIGHT) +
    dot(286, 142, 38, '#86D9BB') + dot(250, 166, 28, '#86D9BB') + dot(322, 166, 28, '#86D9BB') + dot(286, 172, 26, '#86D9BB') +
    dot(262, 158, 7, CORAL) + dot(296, 134, 7, CORAL) + dot(320, 168, 7, CORAL) + dot(284, 174, 7, CORAL) +
    shape('M170 138q12-14 22 0 10-14 22 0-12-5-22 7-10-12-22-7zM206 112q9-10 16 0 7-10 16 0-9-4-16 5-7-9-16-5z', CREAM) +
    ground(296, 288, 270),

  // La vasija partida: se perdió lo que tenía adentro.
  broken: () =>
    star(70, 138, 11, SUN) + dot(116, 172, 3, CREAM) + dot(330, 124, 3.500, CREAM) + dot(346, 196, 2.5, CREAM) + dot(40, 206, 2.5, CREAM) +
    shape('M-1400 262H1800V330H-1400z', '#24386F') +
    `<ellipse cx="206" cy="277" rx="112" ry="12" fill="#5E9BD6"/>` +
    `<g transform="rotate(-9 170 276) translate(-16 0)">${shape('M152 118H197L188 146 206 168 184 194 208 220 186 248 196 278H170C136 262 118 234 118 206 118 178 136 160 160 152V138H152C142 138 142 118 152 118z', CORAL)}${shape('M134 196c-3 20 3 40 16 56l12-5c-11-16-15-33-12-51z', '#F79A80')}</g>` +
    `<g transform="rotate(12 226 276) translate(18 2)">${shape('M197 118H242C252 118 252 138 242 138H234V152C258 160 276 178 276 206 276 234 258 262 224 278H196L186 248 208 220 184 194 206 168 188 146z', '#D9583A')}</g>` +
    shape('M74 280l14-22 20 22zM322 280l10-17 22 17z', CORAL) +
    ground(288, 290, 286),

  // Belén: la estrella y una sola puerta con luz.
  bethlehem: () =>
    rise(star(195, 134, 46, SUN)) +
    dot(66, 132, 3, CREAM) + dot(112, 168, 2.5, CREAM) + dot(300, 128, 3, CREAM) + dot(344, 166, 2.5, CREAM) + star(38, 176, 8, CREAM) +
    shape('M-20 226H44V300H-20zM312 214H372V300H312z', '#8C7CE0') +
    shape('M44 248V232a30 30 0 0 1 60 0V300H44z', ROSE) +
    shape('M104 222H146V300H104z', '#A99BEF') +
    shape('M146 300V222H138V210H252V222H244V300z', CREAM) +
    shape('M244 230H286V300H244z', ROSE) +
    shape('M286 300V246a26 26 0 0 1 52 0V300z', '#A99BEF') +
    shape('M372 240H430V300H372z', ROSE) +
    shape('M176 300V264a19 19 0 0 1 38 0V300z', SUN) +
    shape('M66 250h14v18h-14zM118 240h12v16h-12zM258 248h12v16h-12zM306 250h12v16h-12zM8 244h12v16h-12z', '#4A3B9A') +
    ground(286, 290, 286),

  // La cruz vacía y la tumba abierta.
  risen: () =>
    rise(dot(138, 206, 78, SUN)) +
    hill(262, 228, 268, '#DF6647') +
    shape('M130 112h18v130h-18zM96 142h86v18H96z', NIGHT) +
    shape('M218 300C218 238 250 206 296 206S378 238 384 300z', ROSE) +
    shape('M262 300V268a30 30 0 0 1 60 0V300z', NIGHT) +
    shape('M272 300V272a20 20 0 0 1 40 0V300z', SUN) +
    dot(346, 268, 30, CREAM) + dot(346, 268, 13, '#F2D9B8') +
    ground(286, 288, 292),

  // El regalo.
  gift: () =>
    dot(195, 206, 104, '#23936F') +
    shape('M128 210H262V296H128z', CREAM) +
    shape('M183 210H207V296H183z', CORAL) +
    rise(
      shape('M114 182H276V214H114z', '#FFFFFF') +
        shape('M183 182H207V214H183z', '#D9583A') +
        shape('M195 184C176 184 138 180 138 158S176 140 195 184zM195 184C214 184 252 180 252 158S214 140 195 184z', CORAL) +
        dot(195, 181, 11, '#D9583A')
    ) +
    star(84, 196, 13, CREAM) + star(324, 168, 15, CREAM) + dot(334, 232, 4, SUN) + dot(62, 240, 4, SUN) +
    ground(284, 290, 280),

  // La puerta abierta, al final del camino de la primera pantalla: la pregunta queda de este
  // lado. La hoja es la misma del marco, más angosta porque está abierta hacia acá.
  door: () =>
    star(64, 140, 12, CREAM) + dot(302, 128, 3.5, CREAM) + dot(338, 176, 3, CREAM) + dot(36, 196, 3, CREAM) +
    hill(268, 244, 262, '#3F86CF') +
    shape('M152 258H238C236 272 262 276 284 288 302 298 306 312 300 330H128C134 306 150 288 152 258z', CREAM) +
    shape('M138 260V168a57 57 0 0 1 114 0V260z', CREAM) +
    shape('M152 260V168a43 43 0 0 1 86 0V260z', SUN) +
    shape('M152 260V168C152 140 138 117 120 117S88 140 88 170V282z', CORAL) +
    shape('M88 282V170C88 140 102 117 120 117 108 120 97 142 97 171V279z', '#C9492C') +
    dot(110, 212, 5, CREAM) +
    ground(304, 300, 308),
}
