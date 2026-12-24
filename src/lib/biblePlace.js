// Dónde cae un pasaje en la Biblia de papel, de 0 (Génesis) a 1 (Apocalipsis),
// contando capítulos (puro). Es aproximado, como abrirla «por ahí».
const CHAPTERS = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4, '1SA': 31, '2SA': 24, '1KI': 22, '2KI': 25,
  '1CH': 29, '2CH': 36, EZR: 10, NEH: 13, EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52,
  LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9, OBA: 1, JON: 4, MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14,
  MAL: 4, MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, '1CO': 16, '2CO': 13, GAL: 6, EPH: 6, PHP: 4, COL: 4,
  '1TH': 5, '2TH': 3, '1TI': 6, '2TI': 4, TIT: 3, PHM: 1, HEB: 13, JAS: 5, '1PE': 5, '2PE': 3, '1JN': 5, '2JN': 1,
  '3JN': 1, JUD: 1, REV: 22,
}
const TOTAL = Object.values(CHAPTERS).reduce((a, b) => a + b, 0)

export function placeInBible(usfm, chapter = 1) {
  let before = 0
  for (const [book, n] of Object.entries(CHAPTERS)) {
    if (book === usfm) return (before + Math.min(Math.max(chapter, 1), n) - 1) / (TOTAL - 1)
    before += n
  }
  return null
}

// Una cinta por libro, en orden y con aire entre ellas para que no se encimen.
export function ribbonPlaces(refs, gap = 0.07) {
  const firsts = new Map()
  for (const ref of refs ?? []) {
    if (!firsts.has(ref.book_usfm)) firsts.set(ref.book_usfm, placeInBible(ref.book_usfm, ref.chapter ?? 1))
  }
  const places = [...firsts.values()].filter((p) => p != null).sort((a, b) => a - b)
  for (let i = 1; i < places.length; i++) places[i] = Math.max(places[i], places[i - 1] + gap)
  for (let i = places.length - 1; i >= 0; i--) places[i] = Math.min(places[i], 1 - (places.length - 1 - i) * gap)
  return places
}
