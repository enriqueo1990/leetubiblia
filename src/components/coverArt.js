// El dibujo de cada tapa: formas planas y grandes (enero 2027; antes, un sello de línea en
// un medallón). Caja de 90×120, la misma proporción que la tapa; el dibujo vive de la mitad
// para abajo y el título arriba. Cada uno recibe cuatro colores de su tapa: `a` el
// principal, `b` el que apoya (suelo, agua, sombra), `w` el claro y `c` el fondo.
// Un libro nuevo: un objeto simple y reconocible, sin línea fina ni figuras humanas.

const star = (x, y, s, fill) => `<path d="M${x} ${y - s}l${s * 0.2} ${s * 0.8} ${s * 0.8} ${s * 0.2}-${s * 0.8} ${s * 0.2}-${s * 0.2} ${s * 0.8}-${s * 0.2}-${s * 0.8}-${s * 0.8}-${s * 0.2} ${s * 0.8}-${s * 0.2}z" fill="${fill}"/>`
const waves = (y, fill) => `<path d="M0 ${y}q11.25-9 22.5 0t22.5 0 22.5 0 22.5 0V120H0z" fill="${fill}"/>`
const ground = (y, fill) => `<path d="M0 ${y}H90V120H0z" fill="${fill}"/>`
const lines = (d, stroke, width) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const shape = (d, fill) => `<path d="${d}" fill="${fill}"/>`
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
// Un corazón con la hendidura en (x, y); `s` = medio ancho.
const heart = (x, y, s, fill) => `<path d="M${x} ${y}c${0.12 * s}-${0.35 * s} ${0.3 * s}-${0.5 * s} ${0.52 * s}-${0.5 * s} ${0.66 * s} 0 ${0.72 * s} ${1.1 * s}-${0.52 * s} ${1.95 * s}-${1.24 * s}-${0.85 * s}-${1.18 * s}-${1.95 * s}-${0.52 * s}-${1.95 * s} ${0.22 * s} 0 ${0.4 * s} ${0.15 * s} ${0.52 * s} ${0.5 * s}z" fill="${fill}"/>`

export const ART = {
  // El sol que nace sobre el agua.
  sunrise: ({ a, b }) => dot(45, 92, 29, a) + ground(92, b) + lines('M17 101H73M28 110H62', a, 3.2),
  // La luna entre estrellas, sobre las lomas.
  moon: ({ a, b, w }) => shape('M0 104q22-14 45-4t45-6V120H0z', b) + shape('M56 54a25 25 0 1 0 19 36A21 21 0 0 1 56 54z', a) + dot(77, 57, 2.4, w) + dot(14, 62, 1.8, w) + dot(70, 72, 1.5, w),
  // La estrella de Belén sobre la loma.
  star: ({ a, b, w }) => shape('M0 106q45-16 90 0V120H0z', b) + star(45, 76, 29, a) + dot(16, 66, 1.8, w) + dot(74, 60, 2, w) + dot(72, 92, 1.5, w),
  // Didajé: el pan y la copa.
  breadCup: ({ a, c, w }) => dot(67, 99, 25, a) + shape('M13 58H51C51 78 44 87 32 87S13 78 13 58z', w) + shape('M29 84h6v24h-6zM17 106H47V112H17z', w) + lines('M57 92l8 8M69 86l8 8', c, 3.6),
  // El crismón, calado en un sol.
  chiRho: ({ a, b }) => dot(45, 84, 31, a) + lines('M45 64V106M45 64h6a8.500 8.500 0 0 1 0 17h-6M32 76L58 102M58 76L32 102', b, 5.4),
  // Agustín: el corazón encendido.
  flamingHeart: ({ a, b }) => shape('M45 80c-15-12-5-22-1-34 11 8 18 21 1 34z', b) + heart(45, 78, 28, a),
  // La rosa de Lutero.
  lutherRose: ({ a, b, w }) => [0, 1, 2, 3, 4].map((k) => { const t = ((-90 + 72 * k) * Math.PI) / 180; return dot((45 + 18 * Math.cos(t)).toFixed(1), (84 + 18 * Math.sin(t)).toFixed(1), 13.5, w) }).join('') + heart(45, 80, 14, a) + lines('M45 79V94M39.500 85H50.500', b, 2.8),
  // Belga: el castillo de Tournai.
  castle: ({ a, b, w }) => shape('M4 120V82h8v6h8v-6h8v6h6v32zM86 120V82h-8v6h-8v-6h-8v6h-6v32z', a) + shape('M30 120V62h7v6h5v-6h6v6h5v-6h7v58z', w) + shape('M38 120V100a7 7 0 0 1 14 0V120z', b) + shape('M44 62V42l16 6-13 6v8z', b),
  // Heidelberg: el ancla de «mi único consuelo».
  anchor: ({ a, b }) => waves(90, b) + lines('M45 65V107M30 74H60M20 88c2 13 12 19 25 19s23-6 25-19', a, 7) + `<circle cx="45" cy="57" r="6.500" fill="none" stroke="${a}" stroke-width="6.500"/>`,
  // Calvino: el corazón ofrecido.
  offeredHeart: ({ a, b, w }) => heart(52, 63, 16, a) + shape('M0 92L17 88 22 112 0 119z', b) + shape('M17 90C28 84 38 91 48 91H60C66 91 66 98 60 99H56L67 98 81 88C86 85 91 91 87 96L68 111C58 118 38 112 21 111z', w),
  // Dort: el tulipán.
  tulip: ({ a, b, w }) => lines('M45 80V122', b, 5) + shape('M44 120C24 118 14 104 14 88 32 90 43 102 44 120zM46 120C66 118 76 106 76 94 58 96 47 106 46 120z', b) + shape('M27 50C34 54 37 58 38 62 62 60 56 54 63 50 68 74 60 86 45 86S22 74 27 50z', a) + shape('M45 46C55 56 57 72 45 86 33 72 35 56 45 46z', w),
  // Westminster: el ventanal de la abadía.
  gothicArch: ({ a, b, w }) => shape('M17 120V88C17 68 30 54 45 44 60 54 73 68 73 88V120z', w) + dot(45, 68, 9, b) + shape('M24 120V96C24 89 28 84 33 80 38 84 42 89 42 96V120zM48 120V96C48 89 52 84 57 80 62 84 66 89 66 96V120z', a),
  // Catecismo Menor: la corona.
  crown: ({ a, b, w }) => shape('M17 112L10 70 30 86 45 60 60 86 80 70 73 112z', a) + shape('M16 101H74V112H16z', b) + dot(10, 67, 4.5, w) + dot(45, 56, 5, w) + dot(80, 67, 4.5, w) + dot(30, 106.5, 2.4, w) + dot(45, 106.5, 2.4, w) + dot(60, 106.5, 2.4, w),
  // Las tablas de la ley.
  tablets: ({ a, c, w }) => shape('M11 120V76a16 16 0 0 1 32 0V120z', w) + shape('M47 120V76a16 16 0 0 1 32 0V120z', a) + lines('M20 80H34M20 91H34M20 102H34M56 80H70M56 91H70M56 102H70', c, 4),
  // La casa donde se enseña la fe.
  home: ({ a, b, w }) => shape('M62 56h9v20h-9z', b) + shape('M18 80H72V120H18z', w) + shape('M45 50L82 84H8z', a) + shape('M38 120V104a7 7 0 0 1 14 0V120z', b) + heart(45, 72, 7, w),
  // El agua.
  waters: ({ a, b, w }) => shape('M45 51C57 66 63 74 63 84a18 18 0 0 1-36 0C27 74 33 66 45 51z', w) + waves(94, a) + waves(107, b),
  // La pluma.
  quill: ({ a, b, w }) => shape('M76 44C46 46 26 68 25 98 52 97 75 78 76 44z', w) + shape('M76 44C56 56 38 74 25 98 52 97 75 78 76 44z', a) + lines('M64 58L16 112', b, 3.6) + lines('M34 112H74', b, 3.6),
  // Las montañas.
  mountains: ({ a, b, w }) => dot(24, 62, 9, w) + shape('M-8 120L28 76 66 120z', b) + shape('M18 120L60 54 102 120z', a) + shape('M60 54L73 74.500 66 71 60 78 54 71 47 74.500z', w),
  // El pórtico del Tabernáculo.
  temple: ({ a, b, w }) => shape('M45 54L82 76H8z', a) + shape('M14 80H22V108H14zM32 80H40V108H32zM50 80H58V108H50zM68 80H76V108H68z', w) + shape('M8 108H82V120H8z', b),
  // La vela encendida.
  lamp: ({ a, b, w }) => shape('M34 78H56V120H34z', w) + shape('M45 74c-14-10-4-19 0-30 4 11 14 20 0 30z', a) + shape('M16 112H74V120H16z', b),
  // El libro abierto bajo la estrella.
  storybook: ({ a, b, w }) => shape('M4 74H86V116H4z', b) + shape('M45 78C35 69 20 68 8 70V109C20 107 35 107 45 115 55 107 70 107 82 109V70C70 68 55 69 45 78z', w) + lines('M45 79V112', b, 2.4) + star(45, 58, 13, a),
  // El camino hacia la luz.
  path: ({ a, b, w }) => dot(68, 60, 11, a) + shape('M0 88q20-18 45-6t45-8V120H0z', b) + shape('M28 120C32 104 60 104 50 91 46 85 47 82 50 80l5 1c-2 3-1 6 3 10 13 13-6 15-3 29z', w),
}

// El dibujo listo para insertar. Los colores salen de coverHues.js, nunca de la persona.
export const artMarkup = (th) => ART[th.motif]?.({ a: th.a, b: th.b, w: th.w, c: th.c }) ?? ''
