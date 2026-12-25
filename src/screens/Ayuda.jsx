import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  BookIcon,
  HeartIcon,
  PeopleIcon,
  ChartIcon,
  PencilIcon,
  LockIcon,
  CheckIcon,
  RefreshIcon,
  BellIcon,
  SunIcon,
} from '../components/icons.jsx'
import {
  LandingStyle,
  LandingGlow,
  LandingHeader,
  LandingFooter,
  IconBadge,
  Eyebrow,
  PaletteIcon,
  WifiOffIcon,
  AwardIcon,
  HandsIcon,
  BackToIndex,
  SectionTitle,
  SubTitle,
  AppLink,
} from './landingKit.jsx'
import { DemoStyle, SalaGrupoDemo } from './landingDemos.jsx'
import PhoneShot from './PhoneShot.jsx'
import { scrollTopOnEnter, useAppOrigin, useLandingView } from './landingHydration.js'

// Página pública /ayuda — la REFERENCIA de la app (ver App.jsx, fuera del Gate).
// No es captación: es el manual al que se entra desde Ajustes → Guía de la app,
// pestaña por pestaña, con los 13 planes y los materiales. /info engancha en frío
// y es corta; /ayuda es exhaustiva. Mismo canon que toda página pública: un solo
// acento (Cielo), la MISMA sans del sistema, ancho de lectura acotado, aire en vez
// de tarjetas flotantes (design-canon). El texto bíblico NUNCA se muestra: la app
// acompaña la Biblia física, no la reemplaza (product-principle-physical-bible).

const HOY = [
  { icon: <BookIcon size={22} />, name: 'La lectura de hoy', desc: 'Cada mañana ves solo las referencias del día, grandes y claras. Una pantalla, una tarea.' },
  { icon: <CheckIcon size={22} strokeWidth={2} />, name: 'Marcar como leído', desc: 'Un toque y queda registrado. Si te atrasás, la app te lo dice sin culpa y podés reprogramar.' },
  { icon: <BookIcon size={22} />, name: 'Abrir en tu app de Biblia', desc: 'Un botón te lleva al capítulo exacto del día en YouVersion o BibleGateway, como prefieras, en la versión de tu idioma. Igual, la lectura la hacés en tu Biblia.' },
  { icon: <ChartIcon size={22} />, name: 'Progreso sin culpa', desc: 'Tus días en la Palabra, cuánto llevás del plan y un mapa de las últimas cinco semanas. Para acomodar lo que ya leíste, usá «¿En qué día vas?» en Ajustes.' },
  { icon: <BookIcon size={22} />, name: 'También hoy', desc: 'Debajo de tu lectura aparecen las otras lecturas del día: las de los grupos que seguís y las de tus materiales. Cada fila dice qué toca, y lo que ya terminaste deja de ocupar tu día.' },
  { icon: <AwardIcon size={22} />, name: 'Tu recorrido', desc: 'Arriba de todo en Progreso: tus días en la Palabra, planes terminados y oraciones respondidas.' },
  { icon: <PencilIcon size={22} />, name: 'Mi camino', desc: 'Un diario por mes, con el pasaje que leíste y lo que Dios te fue hablando. Privado, solo tuyo.' },
]

// Los 13 planes sembrados (supabase/migrations, reading_plans). Uno activo a la vez.
const PLANES = [
  { name: 'M’Cheyne', desc: 'Toda la Biblia en un año, cuatro pasajes por día.', dur: '365 días' },
  { name: 'Cronológico', desc: 'La Biblia en el orden en que ocurrieron los hechos.', dur: '365 días' },
  { name: 'Marcos en 16 días', desc: 'El Evangelio de Marcos, un capítulo por día, para empezar a leer.', dur: '16 días' },
  { name: 'Primeros pasos con Jesús', desc: 'Lo esencial de la fe para quien recién empieza.', dur: '21 días' },
  { name: 'Conocer a Jesús', desc: 'Los cuatro Evangelios en orden, dos capítulos por día.', dur: '45 días' },
  { name: 'Proverbios en 31 días', desc: 'Un capítulo de Proverbios por día del mes.', dur: '31 días' },
  { name: 'Semana Santa', desc: 'De Ramos a la Resurrección, siguiendo la última semana de Jesús.', dur: '8 días' },
  { name: 'Adviento', desc: 'De la promesa al pesebre, camino a Navidad.', dur: '25 días' },
  { name: 'Antiguo y Nuevo Testamento', desc: 'Un pasaje de cada uno cada día, toda la Biblia en un año.', dur: '365 días' },
  { name: 'De Génesis a Apocalipsis', desc: 'Toda la Biblia en orden, de principio a fin.', dur: '365 días' },
  { name: 'Nuevo Testamento en 24 semanas', desc: 'El Nuevo Testamento completo, a buen ritmo.', dur: '168 días' },
  { name: '40 días con Dios', desc: 'Lecturas breves para crecer en la fe.', dur: '40 días' },
  { name: 'Oficio Diario (Libro de Oración Común)', desc: 'Leccionario litúrgico de dos años: salmos y lecturas cada día.', dur: '2 años' },
]

// Agrupados por tipo; dentro de cada grupo, en orden cronológico.
const MATERIALES = [
  {
    group: 'Credos y confesiones',
    items: ['Credos de la iglesia antigua', 'Confesión Belga', 'Cánones de Dort', 'Confesión de Fe de Westminster', 'Confesión Bautista de 1689', 'Confesión Bautista de New Hampshire'],
  },
  {
    group: 'Catecismos',
    items: [
      'Catecismo Menor de Lutero',
      'Catecismo de Heidelberg',
      'Catecismo Mayor de Westminster',
      'Catecismo Menor de Westminster',
      'Catecismo de Keach',
      'Catecismo de Spurgeon',
      'Catecismo para Niños de Spurgeon',
      'Catecismo para Niños Pequeños',
    ],
  },
  {
    group: 'Clásicos',
    items: ['La Didajé', 'Confesiones de San Agustín', 'La vida cristiana, de Juan Calvino', 'El progreso del peregrino', 'Santidad, de J. C. Ryle'],
  },
  {
    group: 'Devocionales',
    items: ['Lecturas matutinas de Spurgeon', 'Lecturas vespertinas de Spurgeon'],
  },
]

const ORACION = [
  { icon: <HeartIcon size={22} />, name: 'Pedidos de oración', desc: 'Anotá por quién y por qué estás orando, y volvé a verlo cuando quieras.' },
  { icon: <PeopleIcon size={22} />, name: 'Privado o compartido', desc: 'Guardalo solo para vos, o compartilo con tu grupo para orar juntos.' },
  { icon: <HandsIcon size={22} />, name: 'Orar ahora', desc: 'Un modo para orar primero por tus pedidos y, después, decidir si querés acompañar los de tus grupos.' },
  { icon: <RefreshIcon size={22} />, name: 'Cómo sigue cada pedido', desc: 'El autor cuenta las novedades —«entró a cirugía», «salió bien»— y el grupo acompaña los pedidos largos sin que se apaguen.' },
  { icon: <BellIcon size={22} />, name: 'Cuánto vive el pedido', desc: 'Vos elegís por cuánto tiempo permanece: un día, una semana, un mes o siempre.' },
]

const GRUPOS = [
  { icon: <LockIcon size={22} />, name: 'Uníte con un código', desc: 'Los grupos son privados. Se entra con un código corto; solo los miembros ven lo de adentro.' },
  { icon: <BookIcon size={22} />, name: 'Un plan en común', desc: 'El líder elige un plan para todo el grupo. Con «Leer con el grupo», la lectura se suma a tu Hoy sin soltar tu propio plan. Si preferís que sea tu plan principal, tocá su nombre. Así leen lo mismo, el mismo día.' },
  { icon: <HeartIcon size={22} />, name: 'Pedidos del grupo', desc: 'Vean y oren juntos por los pedidos que cada uno decide compartir, con testimonios cuando llega la respuesta.' },
  { icon: <ChartIcon size={22} />, name: 'Pulso de lectura', desc: 'Si liderás, en el engranaje del grupo ves quién viene leyendo, con el historial de los últimos siete días de cada miembro. Para acompañar, no vigilar.' },
  { icon: <CheckIcon size={22} strokeWidth={2} />, name: 'Resumen para el líder', desc: 'Un panorama del grupo para saber por quién preguntar y a quién animar esta semana.' },
]

const AJUSTES = [
  { icon: <PaletteIcon size={22} />, name: 'Tu color de acento', desc: 'De fábrica es Cielo, la luz de la mañana. Si preferís otro, elegí entre 8 tonos.' },
  { icon: <SunIcon size={22} />, name: 'Claro y oscuro', desc: 'Sigue el modo de tu teléfono. De noche, un gris profundo que descansa la vista.' },
  { icon: <BookIcon size={22} />, name: 'Idioma', desc: 'Español, inglés o portugués. La app y sus avisos siguen el idioma que elijas; los materiales de lectura están en español.' },
  { icon: <BookIcon size={22} />, name: 'Tu Biblia', desc: 'Elegí si el botón de la lectura abre YouVersion o BibleGateway. La versión depende del idioma.' },
  { icon: <CheckIcon size={22} strokeWidth={2} />, name: '¿En qué día vas?', desc: 'Si ya venías leyendo un plan, fijá el día en que vas y la app acomoda tus marcas de lectura.' },
  { icon: <BellIcon size={22} />, name: 'Avisos', desc: 'Un recordatorio diario a tu hora y avisos de los pedidos de tu grupo. Cada uno se enciende o se apaga por separado.' },
  { icon: <PeopleIcon size={22} />, name: 'Compartir tu lectura', desc: 'Si lo activás, tu grupo ve que leíste hoy: solo lo positivo, nunca un «no leyó». Es recíproco: para ver la de los demás, compartís la tuya.' },
  { icon: <PencilIcon size={22} />, name: 'Descargar tu camino', desc: 'Llevate las notas de tu diario en un archivo de texto cuando quieras.' },
  { icon: <WifiOffIcon size={22} />, name: 'Funciona sin conexión', desc: 'Se instala como app y muestra tu lectura de hoy aún sin internet.' },
]

// Rejilla de funciones: badge + nombre + descripción. Aire, sin tarjetas flotantes.
function FeatureGrid({ items, tone, wide = false }) {
  return (
    <div className={`grid gap-x-10 gap-y-8 sm:grid-cols-2 ${wide ? 'lg:grid-cols-3' : ''}`}>
      {items.map((f) => (
        <div key={f.name} className="flex items-start gap-4">
          <IconBadge tone={tone}>{f.icon}</IconBadge>
          <div>
            <p className="text-row font-semibold text-ink">{f.name}</p>
            <p className="mt-1 text-body leading-snug text-ink-soft">{f.desc}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// Encabezado de sección de pestaña: eyebrow + título grande, en el matiz de la pestaña.
function TabHead({ eyebrow, title, intro, tone }) {
  return (
    <>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <SectionTitle className="mt-4 max-w-[560px]">{title}</SectionTitle>
      {intro && (
        <p className="mt-5 max-w-[560px] text-row leading-relaxed text-ink-soft">{intro}</p>
      )}
    </>
  )
}

export default function Ayuda() {
  const from = useAppOrigin()
  useLandingView('ayuda')
  useEffect(() => {
    document.title = 'Lee Tu Biblia — Guía completa de la app'
    scrollTopOnEnter()
  }, [])

  return (
    <div className="relative isolate min-h-[100dvh] bg-app text-ink">
      <LandingStyle />
      <DemoStyle />
      {/* Resplandor suave: presencia cálida detrás del header, sin marketing. */}
      <LandingGlow soft />

      <LandingHeader current="/ayuda" />

      <main id="contenido" tabIndex={-1} className="outline-none">

      {/* ── ENCABEZADO DE MANUAL ─────────────────────────────── */}
      {/* Deliberadamente NO es un hero de landing (sin resplandor de acento, sin
          título gigante centrado): esta página es referencia, no captación, y
          debe leerse como documentación —compacta, alineada a la izquierda, con
          su índice— para no confundirse con /info. */}
      <section className="screen-enter relative mx-auto w-full max-w-[1120px] px-6 pt-10">
        <div className="border-b border-hairline pb-9">
          <Eyebrow>Manual · referencia</Eyebrow>
          <h1 className="lk-h2 mt-4 max-w-[620px]">
            Guía completa de la app
          </h1>
          <p className="mt-3 max-w-[600px] text-callout leading-relaxed text-ink-soft">
            Cada función, de a una: tu lectura y tu progreso, los 13 planes, la
            oración, los grupos de discipulado y los ajustes (el engranaje de Hoy). La Palabra la leés
            en tu Biblia de papel; la app acompaña el hábito.
          </p>
          {/* Índice de las cuatro pestañas — cada chip viste el matiz de su
              pestaña: el índice adelanta el sistema de color de la página. */}
          <nav id="indice" aria-label="Contenido de la guía" className="mt-7 flex scroll-mt-6 flex-wrap gap-2">
            {[
              ['Hoy y Progreso', '#hoy', 'bg-accent-tint text-accent-ink'],
              ['Oración', '#oracion', 'hb-oracion'],
              ['Grupos', '#grupos', 'hb-grupos'],
              ['Ajustes', '#ajustes', 'hb-ajustes'],
            ].map(([label, href, hue]) => (
              <a
                key={href}
                href={href}
                className={`info-cta inline-flex min-h-11 items-center rounded-pill px-4 text-meta font-semibold ${hue} ${hue === 'hb-ajustes' ? 'border border-hairline' : ''}`}
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* ── HOY / LECTURA ────────────────────────────────────── */}
      {/* Sin border-t: el border-b del encabezado de manual ya es el divisor
          (evita la doble línea al inicio). */}
      <section id="hoy" className="mx-auto w-full max-w-[1120px] scroll-mt-6 px-6 pb-16 pt-14">
        <div className="lg:flex lg:items-start lg:gap-16">
          <div className="lg:flex-1">
            <TabHead
              eyebrow="Pestañas · Hoy y Progreso"
              title="Tu lectura del día, sin ruido"
              intro="El corazón de la app. Cada mañana ves qué toca leer; un toque para marcarlo y tu avance se cuida solo, sin regaños."
            />
            <div className="mt-10">
              <FeatureGrid items={HOY} />
            </div>
          </div>
          <div className="mt-12 shrink-0 lg:mt-0">
            <PhoneShot
              shot="hoy"
              caption="Hoy: tu lectura del día, solo en referencias."
              alt="Pantalla Hoy de la app: sobre una tapa azul, el plan Cronológico en el día 14, con «Job» en letra grande, los capítulos 38 y 39 y el botón Marcar como leído; debajo, en «También hoy», dos catecismos de la Biblioteca."
            />
          </div>
        </div>

        {/* Progreso: la captura de la pestaña. */}
        <div className="mt-16 border-t border-hairline pt-12 lg:flex lg:items-center lg:gap-16">
          <div className="lg:flex-1">
            <Eyebrow>Pestaña · Progreso</Eyebrow>
            <SubTitle className="mt-4">Tu constancia, sin reproches</SubTitle>
            <p className="mt-4 max-w-[520px] text-callout leading-relaxed text-ink-soft">
              Todos tus días en la Palabra, cuánto llevás del plan y un mapa de las últimas cinco semanas: cada cuadrado
              pintado es un día que marcaste tu lectura. Los demás quedan suaves, sin avisos rojos. Ahí también está
              «Mi camino».
            </p>
          </div>
          <div className="mt-10 shrink-0 lg:mt-0">
            <PhoneShot
              shot="progreso"
              caption="Progreso: tus días en la Palabra, tu plan y tu racha."
              alt="Pantalla Progreso de la app: 13 días en la Palabra sobre una tapa azul, 13 de 365 días del plan Cronológico y el comienzo del calendario de las últimas cinco semanas, con 13 días de racha."
            />
          </div>
        </div>

        {/* Los 13 planes. */}
        <div className="mt-16 border-t border-hairline pt-12">
          <Eyebrow>Planes de lectura</Eyebrow>
          <SubTitle className="mt-4">Trece planes, uno para cada temporada</SubTitle>
          <p className="mt-4 max-w-[520px] text-callout leading-relaxed text-ink-soft">
            Desde 8 días hasta dos años. Un plan activo a la vez, para no dispersarte.
          </p>
          <ul className="mt-8 flex max-w-[760px] flex-col">
            {PLANES.map((p) => (
              <li
                key={p.name}
                className="flex items-baseline justify-between gap-4 border-t border-hairline py-4 first:border-t-0"
              >
                <div>
                  <p className="text-callout font-semibold text-ink">{p.name}</p>
                  <p className="mt-0.5 text-meta leading-snug text-ink-soft">{p.desc}</p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-label font-semibold text-accent-ink">
                  {p.dur}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Materiales. */}
        <div className="mt-16 border-t border-hairline pt-12">
          <Eyebrow>Materiales opcionales</Eyebrow>
          <SubTitle className="mt-4">Para enriquecer tu tiempo</SubTitle>
          <p className="mt-4 max-w-[520px] text-callout leading-relaxed text-ink-soft">
            Credos, confesiones y catecismos históricos, cada uno con su breve introducción, y un
            devocional para cada mañana del año. En la Biblioteca cada uno tiene su portada: los que
            sumás a tu estante aparecen en Hoy junto a tu lectura, y avanzás a tu ritmo. Una frase que
            te marcó se comparte como imagen, con el color de su libro.{' '}
            <Link to="/biblioteca" className="lk-textlink">
              Ver la Biblioteca
            </Link>
          </p>
          <div className="mt-7 max-w-[760px] space-y-6">
            {MATERIALES.map((g) => (
              <div key={g.group}>
                <p className="text-label font-semibold text-ink-soft">{g.group}</p>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {g.items.map((m) => (
                    <span
                      key={m}
                      className="rounded-pill border border-hairline px-4 py-2 text-meta font-medium text-ink-soft"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <BackToIndex />
      </section>

      {/* ── ORACIÓN ──────────────────────────────────────────── */}
      <section id="oracion" className="band-oracion scroll-mt-6 py-20">
        <div className="mx-auto w-full max-w-[1120px] px-6 lg:flex lg:items-start lg:gap-16">
          <div className="lg:order-2 lg:flex-1">
            <TabHead
              eyebrow="Pestaña · Oración"
              tone="oracion"
              title="Lo que estás pidiendo, en un solo lugar"
              intro="Anotá tus pedidos y volvé a ellos. Guardalos para vos o compartilos con tu gente, acompañá cómo sigue cada uno y celebren juntos la respuesta."
            />
            <div className="mt-10">
              <FeatureGrid items={ORACION} tone="oracion" />
            </div>
          </div>
          <div className="mt-12 shrink-0 lg:order-1 lg:mt-0">
            <PhoneShot
              shot="oracion"
              caption="Oración: tus pedidos y los ya respondidos."
              alt="Pantalla Oración de la app: la tarjeta Orar ahora con cuatro pedidos para hoy, las pestañas Míos y De mis grupos, una lista de cuatro pedidos con un candado de privados y, debajo, los respondidos."
            />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1120px] px-6">
          <BackToIndex />
        </div>
      </section>

      {/* ── GRUPOS ───────────────────────────────────────────── */}
      <section id="grupos" className="mx-auto w-full max-w-[1120px] scroll-mt-6 px-6 py-20">
        <div className="lg:flex lg:items-start lg:gap-16">
          <div className="lg:flex-1">
            <TabHead
              eyebrow="Pestaña · Grupos"
              tone="grupos"
              title="Nadie camina solo"
              intro="Grupos cerrados de discipulado. Se entra por código y nada es público: leen un mismo plan, oran juntos y se acompañan en el camino."
            />
            <div className="mt-10">
              <FeatureGrid items={GRUPOS} tone="grupos" />
            </div>
          </div>
          <div className="mt-12 shrink-0 lg:mt-0">
            <SalaGrupoDemo />
          </div>
        </div>
        <BackToIndex />
      </section>

      {/* ── AJUSTES ──────────────────────────────────────────── */}
      <section id="ajustes" className="scroll-mt-6 border-t border-hairline">
        <div className="mx-auto w-full max-w-[1120px] px-6 py-20">
          <TabHead
            eyebrow="El engranaje · Ajustes"
            tone="ajustes"
            title="Tuya, a tu manera"
            intro="Pequeños detalles para que la app se sienta propia y descanse la vista."
          />
          <div className="mt-10">
            <FeatureGrid items={AJUSTES} tone="ajustes" wide />
          </div>
          <BackToIndex />
        </div>
      </section>

      {/* ── CTA FINAL ────────────────────────────────────────── */}
      <section className="lk-closing border-t border-hairline">
        <div className="mx-auto w-full max-w-[680px] px-6 py-20 text-center">
          <h2 className="lk-display mx-auto max-w-[14ch]">
            Esta mañana, abrí tu Biblia
          </h2>
          <p className="mx-auto mt-4 max-w-[400px] text-[1.125rem] leading-relaxed text-ink-soft">
            Lee Tu Biblia te acompaña el resto: el plan, la racha, la oración y tu gente.
          </p>
          <div className="mx-auto mt-8 max-w-[300px]">
            {/* Quien llega desde Ajustes ya empezó: vuelve a donde estaba. */}
            {from?.to ? (
              <Link to={from.to} className="lk-btn lk-btn-primary w-full">
                Volver a la app
              </Link>
            ) : (
              <AppLink page="ayuda" where="cierre" className="lk-btn lk-btn-primary w-full">
                Empezar gratis
              </AppLink>
            )}
          </div>
          <p className="mt-5 text-meta text-ink-soft">
            ¿Querés la versión corta?{' '}
            <Link to="/info" className="font-semibold text-accent-ink">
              Mirá la presentación
            </Link>
          </p>

        </div>
      </section>

      </main>

      {/* ── FOOTER GLOBAL ────────────────────────────────────── */}
      <LandingFooter current="/ayuda" />
    </div>
  )
}
