// Genera public/og-quien-es-jesus.png: lo que se ve al mandar «¿Quién es Jesús?» por
// WhatsApp. Es la portada de la página (azul, cinta y la pregunta), no la plantilla de las
// landings: quien la recibe ve una pregunta, no la publicidad de una app.
//
// Regenerar:  node scripts/og-quien-es-jesus.mjs
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'

const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:#27629F;color:#fff;font-family:-apple-system,"Helvetica Neue",Arial,sans-serif;padding:0 96px;display:flex;flex-direction:column;justify-content:center}
i{position:absolute;right:112px;top:0;width:64px;height:250px;background:#F2BE4B;clip-path:polygon(0 0,100% 0,100% 100%,50% 88%,0 100%)}
h1{font-size:164px;line-height:.96;letter-spacing:-.05em;font-weight:700}
p{margin-top:40px;font-size:38px}
</style><i></i><h1>¿Quién<br>es Jesús?</h1><p>Lo que la Biblia cuenta de él, en cinco partes cortas</p>`

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1200, height: 630 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.screenshot({ path: fileURLToPath(new URL('../public/og-quien-es-jesus.png', import.meta.url)) })
} finally {
  await browser.close()
}
