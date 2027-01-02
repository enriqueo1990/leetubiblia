// Genera public/og-quien-es-jesus.png: lo que se ve al mandar «¿Quién es Jesús?» por
// WhatsApp. Es la portada de la página (el camino hacia la luz y la pregunta), no la plantilla de las
// landings: quien la recibe ve una pregunta, no la publicidad de una app.
//
// Regenerar:  node scripts/og-quien-es-jesus.mjs
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import { GOSPEL_ART } from '../src/components/gospelArt.js'
import { HUES } from '../src/lib/coverHues.js'

const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{--cover:${HUES.blue.spine};width:1200px;height:630px;position:relative;overflow:hidden;background:${HUES.blue.c};color:#fff;font-family:-apple-system,"Helvetica Neue",Arial,sans-serif}
svg{position:absolute;right:-20px;bottom:0;width:768px;height:630px;overflow:visible}
div{position:absolute;left:72px;top:84px}
h1{font-size:132px;line-height:.98;letter-spacing:-.05em;font-weight:700}
</style><svg viewBox="0 0 390 320">${GOSPEL_ART.path()}</svg><style>svg>path:last-of-type{display:none}</style><div><h1>¿Quién<br>es Jesús?</h1></div>`

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1200, height: 630 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.screenshot({ path: fileURLToPath(new URL('../public/og-quien-es-jesus.png', import.meta.url)) })
} finally {
  await browser.close()
}
