import fs from 'fs'
// Uso: node docs/design-system/scripts/tokens.mjs docs/design-system
// Los valores están copiados de src/styles/tokens.css y de la escala del canon:
// si cambian allá, actualizarlos acá y volver a correrlo (escribe tokens.json,
// tokens.css e imprime los pares de contraste que no pasan).
const S = process.argv[2]
const hex = h => { h = h.replace('#',''); return [0,2,4].map(i => parseInt(h.slice(i,i+2),16)) }
const toHex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2,'0')).join('')
const mix = (a, b, p) => toHex(hex(a).map((v,i) => v*p + hex(b)[i]*(1-p)))
const lum = h => { const c = hex(h).map(v => { v/=255; return v<=0.03928? v/12.92 : ((v+0.055)/1.055)**2.4 }); return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2] }
const cr = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05) }
const rgba = (h, a) => { const [r,g,b] = hex(h); return `rgba(${r}, ${g}, ${b}, ${a})` }

const L = { 'bg-app':'#FAF8F4', surface:'#FFFFFF', 'surface-alt':'#F6F3EE', 'segment-track':'#EFEBE4', 'segment-active':'#FFFFFF', 'text-primary':'#1F1B16', 'text-soft':'#5C564D', hairline:'#E4DED5', 'control-border':'#8A8378', placeholder:'#756E64', faint:'#B9B2A7', 'faint-2':'#DAD3C8', danger:'#C23B32', 'on-danger':'#FFFFFF' }
const D = { 'bg-app':'#131517', surface:'#1C1F22', 'surface-alt':'#262A2E', 'segment-track':'#262A2E', 'segment-active':'#353A40', 'text-primary':'#F1F1EE', 'text-soft':'#A4A8AD', hairline:'#2C3136', 'control-border':'#70767C', placeholder:'#8C9197', faint:'#363B41', 'faint-2':'#565C63', danger:'#FF6B5E', 'on-danger':'#131517' }
const accents = [
  ['sky','Cielo','pastel_sky','#5B9FDF','#8FBFEC','#2B6CB0'],
  ['lavender','Lavanda','pastel_lavender','#9F8BD4','#BCA9E6','#6650A4'],
  ['pink','Chicle','pastel_pink','#D585A8','#ECA9C6','#A63D70'],
  ['mint','Menta','pastel_mint','#57B795','#82D0B1','#227A5B'],
  ['coral','Coral','pastel_coral','#E2906C','#F1B095','#A84E32'],
  ['aqua','Turquesa','pastel_aqua','#49B0B8','#79CFD5','#1F747C'],
  ['sepia','Sepia','sepia_base','#A88B6A','#C2A57E','#765A3D'],
  ['olive','Oliva','sepia_olive','#8C8A5E','#ABA876','#65682F'],
]
const report = []
const chk = (label, fg, bg, min) => { const r = cr(fg,bg); report.push(`${r>=min?'ok  ':'FAIL'} ${r.toFixed(2)} (≥${min}) ${label}`); return r }
for (const [t,P] of [['light',L],['dark',D]]) {
  for (const g of ['bg-app','surface','surface-alt']) {
    chk(`${t}: text-primary / ${g}`, P['text-primary'], P[g], 4.5)
    chk(`${t}: text-soft / ${g}`, P['text-soft'], P[g], 4.5)
    chk(`${t}: placeholder / ${g}`, P.placeholder, P[g], 4.5)
    chk(`${t}: control-border / ${g}`, P['control-border'], P[g], 3)
    chk(`${t}: danger / ${g}`, P.danger, P[g], 4.5)
  }
  chk(`${t}: on-danger / danger`, P['on-danger'], P.danger, 4.5)
}
const inks = {}
for (const [k,name,id,al,ad,act] of accents) {
  const il = mix(al, L['text-primary'], 0.6), id2 = mix(ad, D['text-primary'], 0.6)
  inks[k] = [il, id2]
  chk(`light: accent-ink(${k}) / bg-app`, il, L['bg-app'], 4.5)
  chk(`light: accent-ink(${k}) / surface-alt`, il, L['surface-alt'], 4.5)
  chk(`dark: accent-ink(${k}) / surface`, id2, D.surface, 4.5)
  chk(`dark: accent-ink(${k}) / surface-alt`, id2, D['surface-alt'], 4.5)
  chk(`white / accent-action(${k})`, '#FFFFFF', act, 4.5)
}
const desc = {
  'bg-app':'Fondo de la app y de las hojas (Sheet). Papel claro, apenas cálido; noche gris neutra.',
  surface:'Tarjetas (.card), diálogos, campos de texto sobre el fondo.',
  'surface-alt':'Superficie hundida: campos dentro de una tarjeta, RetryError, círculo de EmptyState, esqueletos, botón «hecho».',
  'segment-track':'Riel del control segmentado (Segmented).',
  'segment-active':'Opción elegida del control segmentado.',
  'text-primary':'Tinta principal: títulos y texto sobre bg-app, surface y surface-alt.',
  'text-soft':'Tinta secundaria: metadata de filas, rótulos de sección, textos de apoyo, ícono de pestaña inactiva. Sobre bg-app, surface y surface-alt.',
  hairline:'Divisores entre filas y el filete de la barra de pestañas. Decorativo: no lleva el 3:1 de un control.',
  'control-border':'Borde de campos, del botón secundario y del switch apagado. ≥3:1 sobre bg-app, surface y surface-alt en ambos temas (oscuro subido a #70767C el 2026-12-07: 3,15:1 sobre surface-alt).',
  placeholder:'Pista dentro de un campo vacío y el nombre del plan en el header de Hoy. 4,5:1 sobre bg-app, surface y surface-alt en ambos temas (subido el 2026-12-07); sigue más claro que text-soft para no parecer texto escrito.',
  faint:'Trazos muy suaves (puntos de un calendario sin actividad). No para texto.',
  'faint-2':'Un paso más visible que faint para marcas suaves. No para texto.',
  danger:'Error inline (InlineError), acción destructiva del ConfirmDialog. Sobre bg-app y surface.',
  'on-danger':'Texto sobre un botón danger.',
}
const tok = []
for (const k of Object.keys(L)) tok.push({ name:k, value:{ light:L[k], dark:D[k] }, usage:desc[k] })
tok.push({ name:'scrim', value:{ light:'rgba(31, 27, 22, 0.32)', dark:'rgba(0, 0, 0, 0.6)' }, usage:'Velo detrás de Sheet y ConfirmDialog (con blur suave).' })
tok.push({ name:'tabbar-bg', value:{ light:'rgba(250, 248, 244, 0.82)', dark:'rgba(19, 21, 23, 0.72)' }, usage:'Cristal de la barra de pestañas y de la action-bar fija (con backdrop-filter blur 20px). Mismo tono que bg-app: en reposo es invisible.' })
const [, , , al, ad, act] = accents[0]
tok.push({ name:'accent', value:{ light:al, dark:ad }, usage:'El acento activo (de fábrica, Cielo). Solo rellenos, barras de progreso y tintes; nunca como texto (≈2,6:1).' })
tok.push({ name:'accent-action', value:act, usage:'Relleno del botón primario, la pill de acción del header, el switch encendido y el avatar propio. Texto blanco (on-accent) encima: 5,3–6,5:1 con los 8 acentos.' })
tok.push({ name:'accent-ink', value:{ light:inks.sky[0], dark:inks.sky[1] }, usage:'El acento como TEXTO o ícono: links, BackLink, pestaña activa, números de capítulo tocables, anillo de foco. En el código es color-mix(accent 60%, text-primary); acá, su valor resuelto para Cielo. Sobre bg-app, surface y surface-alt.' })
tok.push({ name:'accent-tint', value:{ light:rgba(al,0.15), dark:rgba(ad,0.18) }, usage:'Fondo de avatares con iniciales, badges y pills de estado excepcional (accent 15 % claro / 18 % oscuro).' })
tok.push({ name:'accent-tint-nav', value:{ light:rgba(al,0.13), dark:rgba(ad,0.18) }, usage:'Fondo del ítem activo del Sidebar de escritorio.' })
tok.push({ name:'on-accent', value:'#FFFFFF', usage:'Texto e íconos sobre accent-action; perilla del switch.' })
tok.push({ name:'brand-blue', value:'#2B6CB0', usage:'Cuadrado del librito (BrandMark, favicon, imágenes compartidas). Fijo: NO sigue el acento que elige la persona.' })
for (const [k,name,id,l,d,a] of accents) {
  tok.push({ name:`accent-${k}`, value:{ light:l, dark:d }, usage:`${name} (data-accent="${id}"): valor de accent cuando la persona elige ${name}.${k==='sky'?' Acento de fábrica.':''}${k==='sepia'||k==='olive'?' Solo como elección, nunca como base.':''}` })
  tok.push({ name:`accent-${k}-action`, value:a, usage:`accent-action con ${name}: botón primario, switch encendido.` })
  tok.push({ name:`accent-${k}-ink`, value:{ light:inks[k][0], dark:inks[k][1] }, usage:`accent-ink resuelto con ${name}: texto en acento.` })
}
const tokens = {
  name: 'Lee Tu Biblia', version: 1,
  meta: { source:'github', repo:'enriqueo1990/leetubiblia (local)', ref:'app-2027@9008a2b', paths:{ tokens:['src/styles/tokens.css','tailwind.config.js','src/styles/index.css'], fonts:['public/fonts/'], assets:['public/favicon.svg','public/icons/','src/components/icons.jsx'], docs:['.impeccable.md'] }, synced:'2026-12-07' },
  color: { themes:[{id:'light',name:'Claro · Papel y luz'},{id:'dark',name:'Oscuro · Noche'}], tokens: tok },
  type: {
    fonts: [
      { family:'Newsreader', file:'fonts/newsreader-roman-v1.woff2', weight:'200 800', style:'normal' },
      { family:'Newsreader', file:'fonts/newsreader-italic-v1.woff2', weight:'200 800', style:'italic' },
    ],
    families: {
      sans: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif',
      serif: '"Newsreader", Georgia, "Times New Roman", serif',
    },
    groups: [
      { name:'Voz del libro', family:'serif', styles:[
        { name:'display', fontSize:'38px', lineHeight:1.2, fontWeight:500, letterSpacing:'-0.4px', sample:'Juan 3 · Salmos 23', usage:'.text-display: la referencia del día en Hoy. Lo más grande de la pantalla.' },
        { name:'display-sm', fontSize:'31px', lineHeight:1.2, fontWeight:500, letterSpacing:'-0.3px', sample:'Génesis 1–2 · Mateo 1', usage:'.text-display-sm: días de 4 o más pasajes, para que Hoy entre en una pantalla.' },
        { name:'book-text', fontSize:'19px', lineHeight:1.6, fontWeight:400, sample:'Bienaventurado el varón que no anduvo en consejo de malos.', usage:'.book-text: texto corrido de la Biblioteca (devocionales, catecismos). Escala con --reader-scale.' },
      ]},
      { name:'Títulos', family:'sans', styles:[
        { name:'screen-title', fontSize:'30px', lineHeight:1.2, fontWeight:700, sample:'Oración', usage:'Título de pantalla: text-screen font-bold.' },
        { name:'detail-title', fontSize:'24px', lineHeight:1.25, fontWeight:700, sample:'Por la salud de mi mamá', usage:'Título de pantalla de detalle. Nombres largos en 2 líneas, no truncados.' },
        { name:'section-title', fontSize:'20px', lineHeight:1.3, fontWeight:600, sample:'Todavía no hay pedidos', usage:'Título de EmptyState y de tarjetas protagonistas.' },
        { name:'stat', fontSize:'30px', lineHeight:1.1, fontWeight:700, letterSpacing:'-1px', sample:'27', usage:'.stat-num: cifras de StatTile, con dígitos tabulares.' },
      ]},
      { name:'Texto', family:'sans', styles:[
        { name:'row-title', fontSize:'17px', lineHeight:1.35, fontWeight:500, sample:'Trabajo nuevo para Martín', usage:'Título de fila de lista. Peso medio, no semibold: 15 filas en negrita son una pared.' },
        { name:'button', fontSize:'17px', lineHeight:1.3, fontWeight:600, sample:'Marcar como leído', usage:'Texto de .btn-primary (secundario en 500).' },
        { name:'callout', fontSize:'16px', lineHeight:1.45, fontWeight:400, sample:'Recordatorio diario', usage:'text-callout: campos (iOS no hace zoom desde 16), filas de Ajustes, subtítulos e intros de pantalla.' },
        { name:'body', fontSize:'15px', lineHeight:1.5, fontWeight:400, sample:'El atraso es un dato, no un reto.', usage:'Cuerpo funcional: textos de EmptyState, RetryError, diálogos, BackLink (500).' },
        { name:'meta', fontSize:'14px', lineHeight:1.4, fontWeight:400, sample:'Hace 2 días · 4 orando', usage:'Metadata de fila en text-soft. Baja a segunda línea antes que cortarse.' },
        { name:'label', fontSize:'13px', lineHeight:1.3, fontWeight:600, letterSpacing:'0.025em', sample:'QUIÉNES ESTÁN ORANDO', usage:'SectionLabel: rótulo en mayúsculas, text-soft. También el piso de datos (13 px) e InlineError.' },
        { name:'tab-label', fontSize:'12px', lineHeight:1.2, fontWeight:500, sample:'Progreso', usage:'Rótulo de la barra de pestañas (600 en la activa).' },
        { name:'book-kicker', fontSize:'11px', lineHeight:1.3, fontWeight:700, letterSpacing:'0.2em', sample:'CAPÍTULO 4', usage:'.book-kicker: volanta del lector de libros, en la tinta del material.' },
      ]},
    ],
  },
  spacing: { tokens: [
    { name:'space-1', value:'4px', usage:'Padding del riel del Segmented; separaciones mínimas.' },
    { name:'space-2', value:'8px', usage:'Separación rótulo → contenido (SectionLabel mb-2).' },
    { name:'space-3', value:'12px', usage:'Entre tarjetas apiladas (space-y-3); padding vertical de filas; acción-bar arriba.' },
    { name:'space-4', value:'16px', usage:'Padding de tarjeta (p-4) y horizontal de filas.' },
    { name:'space-5', value:'20px', usage:'Padding de ConfirmDialog; margen lateral del Sheet.' },
    { name:'space-6', value:'24px', usage:'Margen lateral de pantalla (gutter).' },
    { name:'space-7', value:'28px', usage:'Separación entre secciones (mt-7) y aire sobre la action-bar.' },
    { name:'space-12', value:'48px', usage:'Margen superior de EmptyState y del Sheet anclado.' },
  ]},
  radius: { tokens: [
    { name:'radius-cover', value:'6px', usage:'rounded-cover: portadas chicas de material (50 px).' },
    { name:'radius-pill', value:'8px', usage:'rounded-pill: chips, barras de esqueleto.' },
    { name:'radius-inner', value:'10px', usage:'rounded-inner: dentro de un riel o lista (opción del Segmented, ítem del Sidebar, mosaicos de ícono chicos). 14 − 4 = 10, concéntrico.' },
    { name:'radius-input', value:'14px', usage:'rounded-input: campos de texto y riel del Segmented.' },
    { name:'radius-card', value:'20px', usage:'rounded-card: tarjetas y botones de bloque (.btn).' },
    { name:'radius-container', value:'24px', usage:'rounded-container: Sheet y ConfirmDialog.' },
    { name:'radius-full', value:'9999px', usage:'Avatares, HeaderAction, switch, círculo de EmptyState.' },
  ]},
  shadow: { tokens: [
    { name:'shadow-card', value:{ light:'0 1px 2px rgba(28, 28, 30, 0.05), 0 6px 20px rgba(28, 28, 30, 0.06)', dark:'0 0 0 1px rgba(255, 255, 255, 0.06)' }, usage:'Elevación de .card y de la opción activa del Segmented. Gris neutro (nada de marrón); en oscuro, un filete claro.' },
    { name:'shadow-overlay', value:{ light:'0 10px 40px rgba(28, 28, 30, 0.22)', dark:'0 0 0 1px rgba(255, 255, 255, 0.08), 0 10px 40px rgba(0, 0, 0, 0.8)' }, usage:'Sheet y ConfirmDialog.' },
  ]},
  // Movimiento (tokens.css, «Movimiento»): «liturgia, no fiesta». Solo
  // transform y opacity; con prefers-reduced-motion todo queda en ~0 ms.
  motion: {
    duration: [
      { name:'dur-fast', value:'150ms', usage:'Respuesta a un toque, color de texto del Segmented, fundido entre pestañas, contador que cambia (count-tick), salida del ConfirmDialog. Tailwind: duration-fast.' },
      { name:'dur-base', value:'240ms', usage:'Controles (Switch, indicador del Segmented), push/pop de pantalla, velos, entrada del ConfirmDialog, contenido que reemplaza al esqueleto (content-in). Tailwind: duration-base.' },
      { name:'dur-sheet', value:'380ms', usage:'Entrada de una hoja (Sheet, Novedades): el panel sube 32 px y se posa. Tailwind: duration-sheet.' },
      { name:'dur-exit', value:'200ms', usage:'Salidas: hoja que se cierra, aviso que se va (fade-out). Lo que se va, se va más rápido de lo que llegó. Tailwind: duration-exit.' },
      { name:'dur-moment', value:'500ms', usage:'Momentos: marcar leído, respondido (moment-in), pasar de pedido en Orar ahora, barras de progreso. Tailwind: duration-moment.' },
    ],
    easing: [
      { name:'ease-out', value:'cubic-bezier(0.25, 0.46, 0.45, 0.94)', usage:'Lo que aparece: fundidos, content-in, moment-in, count-tick. Tailwind: ease-out.' },
      { name:'ease-standard', value:'cubic-bezier(0.4, 0, 0.2, 1)', usage:'Ida y vuelta: colores, flecha de una sección plegable, barras de progreso. Tailwind: ease-standard.' },
      { name:'ease-spring', value:'cubic-bezier(0.32, 0.72, 0, 1)', usage:'La «hoja de iOS»: arranca decidida y se posa sin rebote. Sheet, push/pop, Switch, Segmented, ConfirmDialog. Tailwind: ease-spring.' },
      { name:'ease-in', value:'cubic-bezier(0.4, 0, 1, 1)', usage:'Solo salidas (sheet-out, fade-out, dialog-out). Tailwind: ease-in.' },
    ],
  },
  size: { tokens: [
    { name:'touch-target', value:'44px', usage:'Mínimo de todo lo tocable: botones, BackLink, pill del header, switch.' },
    { name:'tabbar-height', value:'56px', usage:'Alto de los ítems de la barra de pestañas (+1 px de filete).' },
    { name:'avatar', value:'40px', usage:'Avatar con iniciales en listas.' },
    { name:'empty-icon', value:'72px', usage:'Círculo del ícono de EmptyState.' },
    { name:'content-max', value:'600px', usage:'Ancho de columna (max-w-content). En pantallas grandes crece el aire, no el contenido.' },
  ]},
}
// Nombre de la clase de Tailwind de cada estilo (tailwind.config.js → fontSize).
const twClass = { 'screen-title':'text-screen', 'detail-title':'text-detail', 'section-title':'text-section', 'row-title':'text-row', body:'text-body', meta:'text-meta', label:'text-label', 'tab-label':'text-caption' }
for (const g of tokens.type.groups) for (const st of g.styles) if (twClass[st.name]) st.usage += ` Tailwind: ${twClass[st.name]}.`
fs.writeFileSync(`${S}/tokens.json`, JSON.stringify(tokens, null, 2))

// tokens.css as compiled
const cssVal = v => v
let css = `/* Lee Tu Biblia · Sistema de diseño — generated from tokens.json */\n`
const colorLines = th => tok.map(t => `  --${t.name}: ${typeof t.value==='string'?t.value:(t.value[th]??t.value.light)};`)
const shadowLines = th => tokens.shadow.tokens.map(t => `  --${t.name}: ${t.value[th]};`)
css += `:root, [data-theme="light"] {\n${colorLines('light').join('\n')}\n${shadowLines('light').join('\n')}\n}\n`
css += `[data-theme="dark"] {\n${colorLines('dark').join('\n')}\n${shadowLines('dark').join('\n')}\n}\n`
css += `:root {\n${[...tokens.spacing.tokens,...tokens.radius.tokens,...tokens.size.tokens,...tokens.motion.duration,...tokens.motion.easing].map(t=>`  --${t.name}: ${t.value};`).join('\n')}\n  --font-sans: ${tokens.type.families.sans};\n  --font-serif: ${tokens.type.families.serif};\n}\n`
for (const g of tokens.type.groups) for (const s of g.styles) {
  css += `.${s.name} { font-family: var(--font-${g.family}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight};${s.letterSpacing?` letter-spacing: ${s.letterSpacing};`:''} }\n`
}
for (const f of tokens.type.fonts) css += `@font-face { font-family: "${f.family}"; src: url("${f.file}") format("woff2"); font-weight: ${f.weight}; font-style: ${f.style}; font-display: swap; }\n`
fs.writeFileSync(`${S}/tokens.css`, css)

console.log(report.filter(r=>r.startsWith('FAIL')).join('\n'))
console.log(Object.entries(inks).map(([k,v])=>k+' '+v).join('\n'))
