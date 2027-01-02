import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { defineConfig, build as viteBuild } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { INFO_META, faqJsonLd } from './src/screens/infoCopy.js'
import { GOSPEL_META } from './src/data/gospel.js'
import { BIBLIOTECA_META, BIBLIOTECA_URL, bibliotecaFaqJsonLd } from './src/screens/bibliotecaCopy.js'

// Meta social propia de cada landing pública (ver src/screens/Info.jsx y
// GruposDiscipulado.jsx). El sitio es un SPA con las meta OG estáticas en index.html;
// los scrapers (WhatsApp, Facebook…) NO ejecutan JS, así que un preview distinto
// por ruta exige un HTML estático propio. El plugin clona el index.html ya
// construido —conservando los assets hasheados (absolutos), de modo que cada
// página bootea la MISMA app— y sólo reemplaza el bloque SEO/social entre los
// marcadores SEO:start/SEO:end.
//
// IMPORTANTE: cada landing se emite como ÍNDICE DE CARPETA (info/index.html), no
// como info.html. Cloudflare Pages sirve /info desde info/index.html directo,
// sin redirección ni colisión con reglas de SPA fallback. Por eso NO hay regla
// de reescritura en _redirects: basta el índice de carpeta + el fallback SPA.
// Para sumar una landing: entrada acá + su og-*.png (scripts/og-*.mjs).
// Arquitectura hub-y-radios: /info es la puerta; /lideres, /ayuda y /privacidad
// son hermanas planas conectadas por el footer global. Las rutas antiguas
// (/grupos-de-discipulado, /guia-lideres, /guia) ya NO se emiten: se redirigen
// con 301 en public/_redirects. /lideres reusa la OG del recorrido de líderes;
// /ayuda reusa la OG del manual; /privacidad cae en la OG por defecto.
const LANDING_PAGES = [
  {
    file: 'info/index.html',
    route: '/info',
    screen: 'Info',
    // Título y descripción vienen de infoCopy.js: la misma fuente que usa Info.jsx.
    title: INFO_META.title,
    description: INFO_META.description,
    url: 'https://leetubiblia.com/info',
    image: 'https://leetubiblia.com/og-info.png',
    alt: 'Lee Tu Biblia — Tu Biblia de papel, cada mañana',
    // FAQPage SOLO acá: el FAQ visible de /info es la fuente (infoCopy.js), así el
    // marcado y el texto en pantalla coinciden palabra por palabra.
    jsonLd: faqJsonLd,
  },
  {
    file: 'lideres/index.html',
    route: '/lideres',
    screen: 'Lideres',
    title: 'Lee Tu Biblia — Para líderes de grupos de discipulado',
    description:
      'Cómo usar la app con tu grupo pequeño: armalo en 3 pasos, lean el mismo plan, vean quién leyó y oren unos por otros. Gratis y sin publicidad.',
    url: 'https://leetubiblia.com/lideres',
    image: 'https://leetubiblia.com/og-lideres.png',
    alt: 'Lee Tu Biblia — para líderes de grupos de discipulado',
  },
  {
    file: 'biblioteca/index.html',
    route: '/biblioteca',
    screen: 'Biblioteca',
    // Título, descripción y FAQ vienen de bibliotecaCopy.js: la misma fuente que
    // usa Biblioteca.jsx, así el FAQPage coincide palabra por palabra con lo visible.
    title: BIBLIOTECA_META.title,
    description: BIBLIOTECA_META.description,
    url: BIBLIOTECA_URL,
    image: 'https://leetubiblia.com/og-biblioteca.png',
    alt: 'Lee Tu Biblia — Biblioteca: para leer despacio, además de tu Biblia',
    jsonLd: bibliotecaFaqJsonLd,
  },
  {
    file: 'ayuda/index.html',
    route: '/ayuda',
    screen: 'Ayuda',
    title: 'Lee Tu Biblia — Guía completa de la app',
    description:
      'El manual completo, pestaña por pestaña: tu lectura y los 13 planes, la oración, los grupos de discipulado y los materiales. Acompaña tu Biblia de papel, no la reemplaza.',
    url: 'https://leetubiblia.com/ayuda',
    image: 'https://leetubiblia.com/og-guia.png',
    alt: 'Lee Tu Biblia — guía completa de la app',
  },
  {
    file: 'privacidad/index.html',
    route: '/privacidad',
    screen: 'Privacidad',
    title: 'Lee Tu Biblia — Privacidad',
    description:
      'Qué guardamos y qué no, en simple: privado por defecto, sin publicidad, no vendemos tus datos, y podés borrar tu cuenta y todo lo tuyo cuando quieras.',
    url: 'https://leetubiblia.com/privacidad',
    image: 'https://leetubiblia.com/og-privacidad.png',
    alt: 'Lee Tu Biblia — privacidad: tu vida con Dios es tuya',
  },
  {
    file: 'quien-es-jesus/index.html',
    route: '/quien-es-jesus',
    screen: 'QuienEsJesus',
    title: GOSPEL_META.title,
    description: GOSPEL_META.description,
    url: GOSPEL_META.url,
    image: 'https://leetubiblia.com/og-quien-es-jesus.png',
    alt: '¿Quién es Jesús?',
  },
]

// Escapa texto para HTML / atributos (los títulos y descripciones son texto plano).
const esc = (str) =>
  String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// JSON-LD por página, dentro del bloque SEO (no se repite en las demás). `<` va
// escapado para que ningún texto cierre el <script>.
function jsonLdBlock(build) {
  if (!build) return ''
  const json = JSON.stringify(build(), null, 2).replace(/</g, '\\u003c')
  return `\n\n    <script type="application/ld+json">\n${json}\n    </script>`
}

// Genera el bloque SEO/social por página (mismo orden de tags que index.html).
function seoBlock({ title: rawTitle, description: rawDescription, url, image, alt: rawAlt, jsonLd }) {
  const title = esc(rawTitle)
  const description = esc(rawDescription)
  const alt = esc(rawAlt)
  return `<title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="canonical" href="${url}" />

    <!-- Open Graph (WhatsApp, Facebook, LinkedIn…) -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Lee Tu Biblia" />
    <meta property="og:locale" content="es_ES" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${alt}" />

    <!-- Twitter / X -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:image:alt" content="${alt}" />${jsonLdBlock(jsonLd)}`
}

// PRERENDER REAL de las landings. Además de cambiar el bloque SEO, cada página se
// emite con su contenido DENTRO de <div id="root"> (HTML estático del componente
// React) y SIN el splash de arranque (que es de la app privada y trae el
// versículo): los rastreadores que no ejecutan JS —incluidos los bots de IA que
// robots.txt invita— ven el h1, los textos y los enlaces internos, y el visitante
// en frío ve la página en el primer pintado en vez del splash. Al cargar, main.jsx
// la HIDRATA (data-prerendered) sin reemplazarla.
//
// Cómo (react-dom/server, sin navegador): se compila src/prerender.jsx con
// `build.ssr` de Vite a un directorio temporal, se importa y se llama una vez por
// ruta. Se eligió sobre puppeteer-core porque no necesita Chrome en la máquina de
// build (Cloudflare Pages no lo trae), no tiene servidor ni puertos ni esperas, y
// da el mismo HTML siempre. Las landings no tocan Supabase ni localStorage al
// renderizar (lo que depende del navegador se resuelve post-hidratación; ver
// src/screens/landingHydration.js), así que no hace falta ejecutar el cliente.
//
// Orden: el closeBundle va `pre` y `sequential` para que los HTML finales existan
// ANTES de que vite-plugin-pwa calcule el precache (su revision hash sale de ellos).
const SPLASH_DIV_START = '<div id="ltb-splash">'
const ROOT_DIV = '<div id="root"></div>'
const SPLASH_CSS_START = '      #ltb-splash {'

let latestClientBundle = null
// <link rel="preconnect"> a Supabase de index.html (con su salto de línea).
const SUPABASE_PRECONNECT = /\n\s*<link rel="preconnect" href="[^"]*" crossorigin data-ltb-supabase \/>/
const PRECONNECT_MARK = '<!-- ltb:supabase-preconnect'

// Abre la conexión (DNS + TLS) con Supabase mientras baja el JS: la sesión y el
// perfil del arranque ya no la pagan. Se inyecta desde acá y no con un
// %VITE_SUPABASE_URL% en index.html porque, sin la variable (build de prueba, CI
// sin secretos), Vite corta el build antes de que nadie pueda limpiar el href
// roto. Sin variable, simplemente no hay preconnect. Va justo antes del
// comentario-marca para quedar arriba en el <head>, donde el escáner lo ve antes.
function supabasePreconnectPlugin() {
  let url = ''
  return {
    name: 'ltb-supabase-preconnect',
    configResolved(config) {
      url = config.env.VITE_SUPABASE_URL || ''
    },
    transformIndexHtml(html) {
      if (!url || !html.includes(PRECONNECT_MARK)) return html
      // Comillas: la URL es de configuración propia, pero se escapa igual.
      const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      return html.replace(
        PRECONNECT_MARK,
        `<link rel="preconnect" href="${href}" crossorigin data-ltb-supabase />\n    ${PRECONNECT_MARK}`
      )
    },
  }
}

// Cierre transitivo de imports estáticos desde el entry, PrivateRoot, Hoy y las
// otras tres pestañas (+ elegir un plan y Tu recorrido): garantiza que el arranque offline
// tras actualizar incluya cada chunk crítico, y que cambiar de pestaña sin red
// funcione desde la instalación, sin mantener listas manuales ni precachear
// chunks pesados (heic, Admin, etc.). Las pestañas se precargan igual en ocioso
// (src/lib/routeImports.js): tenerlas en el precache evita bajarlas dos veces.
//
// Hoy carga sus hojas y ofertas con lazy() (ReflectionSheet, Mi tiempo, la foto…):
// sus imports dinámicos DIRECTOS también entran, con su cierre estático, para que
// marcar leído y escribir la nota anden sin red como antes de partirlas.
const CRITICAL_SCREENS = ['Hoy', 'Oracion', 'Grupos', 'Lecturas', 'Planes', 'Progreso'].map((s) => `/src/screens/${s}.jsx`)
function criticalPrecacheFiles(bundle) {
  const files = new Set()
  if (!bundle) return files
  const chunks = Object.values(bundle).filter((chunk) => chunk.type === 'chunk')
  // Se busca por los módulos que contiene el chunk y no por facadeModuleId: Rollup
  // lo deja en null cuando el chunk de una pantalla no tiene una fachada única
  // (pasó con Hoy al compartir su import con la precarga), y la pantalla quedaba
  // fuera del precache sin ningún aviso.
  const holds = (chunk, test) => chunk.moduleIds.some(test)
  const roots = chunks.filter(
    (chunk) =>
      chunk.isEntry ||
      holds(chunk, (id) => id.endsWith('/src/PrivateRoot.jsx')) ||
      holds(chunk, (id) => CRITICAL_SCREENS.some((s) => id.endsWith(s))) ||
      // El onboarding (lazy en Gate.jsx) también: antes viajaba dentro de
      // PrivateRoot; sin red, una sesión vencida tiene que poder mostrar la bienvenida.
      holds(chunk, (id) => id.includes('/src/screens/onboarding/')) ||
      // «¿Quién es Jesús?»: se abre para mostrársela a alguien, con o sin señal.
      holds(chunk, (id) => id.endsWith('/src/screens/QuienEsJesus.jsx')) ||
      // Inglés y portugués (i18n/index.js los baja aparte): sin esto, quien usa la
      // app en esos idiomas la vería en español al abrirla sin conexión.
      holds(chunk, (id) => /\/src\/i18n\/(en|pt)\.json$/.test(id))
  )
  const hoy = chunks.find((chunk) => holds(chunk, (id) => id.endsWith('/src/screens/Hoy.jsx')))
  if (!hoy) throw new Error('[pwa-precache] No encuentro el chunk de Hoy en el bundle.')
  for (const s of CRITICAL_SCREENS) {
    if (!chunks.some((chunk) => holds(chunk, (id) => id.endsWith(s)))) {
      throw new Error(`[pwa-precache] No encuentro ${s} en el bundle.`)
    }
  }
  roots.push(...hoy.dynamicImports.map((f) => bundle[f]).filter(Boolean))
  const visit = (fileName) => {
    if (files.has(fileName)) return
    const chunk = bundle[fileName]
    if (!chunk || chunk.type !== 'chunk') return
    files.add(fileName)
    chunk.imports.forEach(visit)
  }
  roots.forEach((r) => visit(r.fileName))
  return files
}

function landingHtmlPlugin() {
  let resolved
  let clientBundle = null
  return {
    name: 'ltb-landing-html',
    apply: 'build',
    configResolved(config) {
      resolved = config
    },
    generateBundle(_options, bundle) {
      clientBundle = bundle
      latestClientBundle = bundle
    },
    closeBundle: {
      sequential: true,
      order: 'pre',
      async handler() {
        const root = resolved.root
        const outDir = resolve(root, resolved.build.outDir)
        const html = readFileSync(resolve(outDir, 'index.html'), 'utf8')

        // Plantilla sin splash: se le quita el div y las reglas CSS del splash (se
        // conservan las del fondo de html/body, que evitan el fogonazo blanco).
        const splashAt = html.indexOf(SPLASH_DIV_START)
        const rootAt = html.indexOf(ROOT_DIV)
        const cssAt = html.indexOf(SPLASH_CSS_START)
        const cssEnd = html.indexOf('</style>', cssAt)
        if (splashAt === -1 || rootAt === -1 || rootAt < splashAt || cssAt === -1 || cssEnd === -1) {
          throw new Error(
            '[ltb-landing-html] No encuentro el splash (#ltb-splash) / #root / sus estilos en dist/index.html: ¿cambió index.html?'
          )
        }
        // Las landings no hablan con Supabase (Root.jsx): el preconnect de la app
        // solo gastaría un apretón de manos TLS en datos móviles.
        const template = (html.slice(0, cssAt) + html.slice(cssEnd, splashAt) + html.slice(rootAt)).replace(
          SUPABASE_PRECONNECT,
          ''
        )

        // Reemplazamos SOLO el bloque entre los marcadores SEO:start/SEO:end (el
        // JSON-LD y el resto del <head> se conservan). Si faltan, fallamos ruidoso.
        const open = '<!-- SEO:start'
        const close = '<!-- SEO:end -->'
        const openAt = template.indexOf(open)
        const startBody = template.indexOf('-->', openAt)
        const closeAt = template.indexOf(close)
        if (openAt === -1 || startBody === -1 || closeAt === -1) {
          throw new Error(
            '[ltb-landing-html] No encuentro los marcadores SEO:start/SEO:end en dist/index.html.'
          )
        }
        const head = template.slice(0, startBody + 3)
        const tail = template.slice(closeAt + close.length)

        const render = await loadPrerender(root)

        // Chunks que el entry ya precarga: no se repiten.
        const alreadyLoaded = new Set(
          [...html.matchAll(/(?:href|src)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1].slice(1))
        )

        for (const page of LANDING_PAGES) {
          const markup = await render(page.route)
          if (!/<h1[\s>]/.test(markup) || markup.includes('ltb-splash')) {
            throw new Error(`[ltb-landing-html] El prerender de ${page.route} no trae un <h1> o trae el splash.`)
          }
          assertAssetsExist(markup, outDir, page.route)

          const seo = `\n    ${seoBlock(page)}\n    ${preloadLinks(page.screen, clientBundle, alreadyLoaded)}\n    ${close}`
          const pageHtml = (head + seo + tail).replace(
            ROOT_DIV,
            () => `<div id="root" data-prerendered>${markup}</div>`
          )
          const outFile = resolve(outDir, page.file)
          mkdirSync(dirname(outFile), { recursive: true })
          writeFileSync(outFile, pageHtml)
        }
      },
    },
  }
}

// <link rel="modulepreload"> del chunk de la página y de sus imports estáticos
// (landingKit…): el navegador los baja en paralelo con el entry en vez de
// descubrirlos en cascada (HTML → entry → chunk → kit).
function preloadLinks(screen, bundle, skip) {
  if (!bundle) return ''
  const page = Object.values(bundle).find(
    (chunk) => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith(`/src/screens/${screen}.jsx`)
  )
  if (!page) return ''
  const files = new Set()
  const visit = (fileName) => {
    if (files.has(fileName) || skip.has(fileName)) return
    const chunk = bundle[fileName]
    if (!chunk || chunk.type !== 'chunk') return
    files.add(fileName)
    chunk.imports.forEach(visit)
  }
  visit(page.fileName)
  return [...files].map((f) => `<link rel="modulepreload" crossorigin href="/${f}" />`).join('\n    ')
}

// Los assets que el SSR referencia (capturas PNG) deben ser los MISMOS archivos con
// hash que emitió el build del cliente; si no, la landing mostraría imágenes rotas.
function assertAssetsExist(markup, outDir, route) {
  for (const [, url] of markup.matchAll(/(?:src|href|srcSet)="(\/assets\/[^"?#]+)"/g)) {
    if (!existsSync(resolve(outDir, url.slice(1)))) {
      throw new Error(`[ltb-landing-html] ${route} referencia ${url}, que no existe en dist/.`)
    }
  }
}

// Compila src/prerender.jsx (SSR) y devuelve renderRoute(url) → HTML.
async function loadPrerender(root) {
  const ssrDir = resolve(root, 'node_modules/.ltb-prerender')
  rmSync(ssrDir, { recursive: true, force: true })
  await viteBuild({
    root,
    configFile: false,
    logLevel: 'warn',
    plugins: [react()],
    define: { 'import.meta.env.VITE_APP_BUILD': JSON.stringify(buildId()) },
    // react-router-dom@6 no declara "exports": Node no resuelve su /server como ESM,
    // así que se empaqueta junto al resto (react y react-dom quedan externos).
    ssr: { noExternal: ['react-router-dom', 'react-router', '@remix-run/router'] },
    build: {
      ssr: resolve(root, 'src/prerender.jsx'),
      outDir: ssrDir,
      emptyOutDir: true,
      copyPublicDir: false,
      minify: false,
      rollupOptions: {
        output: { format: 'es', entryFileNames: 'prerender.mjs', chunkFileNames: '[name]-[hash].mjs' },
      },
    },
  })
  const mod = await import(pathToFileURL(resolve(ssrDir, 'prerender.mjs')).href)
  return mod.renderRoute
}

// Código del build: el commit corto. Cloudflare Pages lo pasa en
// CF_PAGES_COMMIT_SHA; en local sale de git. Se muestra junto a la versión
// ("Versión 2.0.0 · 34b4e4b") para saber qué tiene cada aparato.
function buildId() {
  const sha = process.env.CF_PAGES_COMMIT_SHA
  if (sha) return sha.slice(0, 7)
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

// Manifest de la PWA. theme_color usa el fondo claro por defecto; el color real
// se sincroniza en runtime con el modo activo (ver src/hooks/useTheme.js).
export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_BUILD': JSON.stringify(buildId()),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          // El conversor HEIC (~3 MB) va en su propio chunk y NO se llama vendor-*:
          // así no entra en el precache ni en el arranque; se baja al usarse
          // (ver src/lib/heic.js) y lo guarda la caché ltb-app-code.
          if (id.includes('heic-to')) return 'heic'
          // iceberg-js lo arrastra @supabase/storage-js: sin esto caía en `vendor`,
          // que el entry precarga (modulepreload) aun en las landings, que no usan
          // Supabase. Con el resto del cliente solo baja cuando se entra a la app.
          if (id.includes('@supabase') || id.includes('iceberg-js')) return 'vendor-supabase'
          if (id.includes('react')) return 'vendor-react'
          return 'vendor'
        },
      },
    },
  },
  // El dev server honra el PORT asignado por el entorno (p. ej. el harness de
  // preview, que puede reasignar el puerto si 5173 está ocupado). En prod no
  // aplica: el build no usa esta sección.
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
  plugins: [
    react(),
    supabasePreconnectPlugin(),
    landingHtmlPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Lee Tu Biblia',
        short_name: 'Lee Tu Biblia',
        description: 'Lectura bíblica y oración, simple y privada.',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        background_color: '#F6F8FB',
        theme_color: '#F6F8FB',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Activar la nueva versión en cuanto se descarga y eliminar precaches
        // de versiones anteriores. Los headers de public/_headers evitan que
        // el navegador/CDN sirva un sw.js viejo y bloquee este ciclo.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Precache: shell, estilos, iconos y el CAMINO CRÍTICO hasta Hoy (la pantalla
        // privada de arranque). Sin esto, tras una actualización el primer arranque
        // sin red pedía chunks con hash nuevo que no estaban en ninguna caché, el
        // `lazy()` fallaba y la app quedaba en una pantalla de error en bucle.
        // El resto (otras pantallas, materiales, capturas, heic) se guarda al usarse
        // vía runtimeCaching, en vez de descargar ~2 MB al instalar.
        //
        // `manifestTransforms` filtra `assets/*.js` usando el grafo real de Rollup
        // (`criticalPrecacheFiles`), evitando desincronizaciones al sumar módulos a Hoy.
        globPatterns: [
          '**/*.{html,css,svg}',
          'registerSW.js',
          'manifest.webmanifest',
          'icons/*.png',
          'assets/*.js',
        ],
        globIgnores: ['assets/heic-*.js'],
        manifestTransforms: [
          (entries) => {
            const critical = criticalPrecacheFiles(latestClientBundle)
            if (!critical.size) {
              throw new Error('[pwa-precache] No se pudo resolver el camino crítico de PrivateRoot + Hoy.')
            }
            return {
              manifest: entries.filter(
                (entry) => !entry.url.startsWith('assets/') || !entry.url.endsWith('.js') || critical.has(entry.url)
              ),
            }
          },
        ],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.js$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'ltb-app-code',
              // El fallback SPA de _redirects responde index.html con 200 a un chunk
              // que ya no existe. Guardarlo como si fuera JS rompería esa pantalla.
              plugins: [
                {
                  cacheWillUpdate: async ({ response }) =>
                    response.ok && /javascript/.test(response.headers.get('content-type') || '')
                      ? response
                      : null,
                },
              ],
              // Acá también quedan las obras de la Biblioteca: con pocas entradas, cada
              // versión nueva desalojaba la que alguien estaba leyendo.
              expiration: { maxEntries: 200, maxAgeSeconds: 90 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /\/assets\/.*\.js$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'ltb-app-code',
              // El fallback SPA de _redirects responde index.html con 200 a un chunk
              // que ya no existe. Guardarlo como si fuera JS rompería esa pantalla.
              plugins: [
                {
                  cacheWillUpdate: async ({ response }) =>
                    response.ok && /javascript/.test(response.headers.get('content-type') || '')
                      ? response
                      : null,
                },
              ],
              // Acá también quedan las obras de la Biblioteca: con pocas entradas, cada
              // versión nueva desalojaba la que alguien estaba leyendo.
              expiration: { maxEntries: 200, maxAgeSeconds: 90 * 24 * 60 * 60 },
            },
          },
          // Newsreader, solo en las landings (/fonts): no entra en la instalación; se
          // baja la primera vez que se usa y queda guardada.
          {
            urlPattern: /\/fonts\/newsreader-.*\.woff2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ltb-fonts',
              expiration: { maxEntries: 8, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /\/assets\/.*\.(?:png|jpg|jpeg|webp)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ltb-images',
              expiration: { maxEntries: 30, maxAgeSeconds: 30 * 24 * 60 * 60 },
            },
          },
        ],
        // Inyecta los handlers de Web Push en el SW generado (ver public/sw-push.js).
        importScripts: ['sw-push.js'],
      },
    }),
  ],
})
