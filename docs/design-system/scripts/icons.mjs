import fs from 'fs'
// Uso: node docs/design-system/scripts/icons.mjs src/components/icons.jsx docs/design-system/assets/Icons
// (después, quitar a mano el relleno oculto de heart.svg)
const src = fs.readFileSync(process.argv[2], 'utf8')
const out = process.argv[3]
const re = /export const (\w+) = [^\n]*\n\s*<Icon[^>]*>([\s\S]*?)<\/Icon>/g
let m, n = 0
while ((m = re.exec(src))) {
  let body = m[2]
    .replace(/\s*className="[^"]*"/g, '')
    .replace(/style=\{\{ fill: 'var\(--bg-app\)' \}\}/g, 'fill="#FAF8F4"')
    .replace(/<g>/g, '<g>').replace(/\n\s*/g, '\n  ').trim()
  const name = m[1].replace(/Icon$/, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1F1B16" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">\n  ${body}\n</svg>\n`
  fs.writeFileSync(`${out}/${name}.svg`, svg); n++
}
console.log(n)
