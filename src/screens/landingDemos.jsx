import { Fragment } from 'react'
import { DEMO_CSS } from './demoStyles.js'
import { PS_CSS } from './phoneShotStyles.js'
import { GearIcon } from '../components/icons.jsx'
import { materialTheme } from '../lib/materialTheme.js'

// Demos de pantalla para las landings: la app dibujada en HTML/CSS con datos de
// EJEMPLO y SOLO referencias de capítulos (nunca texto bíblico: la Biblia es la de
// papel). Quedan SOLO las pantallas de las que no hay captura real, porque hacen
// falta otros usuarios: Hoy con la lectura de un grupo, la sala del grupo y el pulso
// del líder. El resto de las pantallas (Hoy, Orar ahora, Oración, Progreso,
// Biblioteca y el lector) son capturas reales: ver PhoneShot.jsx. Cada demo lleva el
// rótulo «Demo con datos de ejemplo», que lo distingue de una captura.
//
// Son estáticos, acompañan el modo claro/noche de la página, no necesitan JS ni se
// mueven. Cada pantalla sigue a la de la app (Hoy.jsx, GroupDetail y groupDetail/*)
// y repite sus cadenas de es.json (groupDetail.*, hoy.*). Si la app cambia, se
// actualiza acá. Los nombres son inventados. Cada demo es un role="img" con su
// descripción: el lector de pantalla recibe el resumen, no la maqueta.
//
// Se renderiza en Node al prerenderizar: nada de window/localStorage acá. La
// página que use un demo monta <DemoStyle /> una vez (incluye el marco y los estilos
// de PhoneShot, así que no hace falta montar PhoneShotStyle además).

export function DemoStyle() {
  return <style dangerouslySetInnerHTML={{ __html: DEMO_CSS + PS_CSS }} />
}

// ── Íconos (mismo trazo que la app; el tamaño lo pone el CSS de cada contenedor) ──
const Svg = ({ children, className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
)
export const IconPeople = () => (
  <Svg>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19c.4-3 2.6-4.6 5.5-4.6s5.1 1.6 5.5 4.6" />
    <circle cx="17" cy="9.5" r="2.3" />
    <path d="M16.5 14.6c2.4-.2 3.8 1 4.2 3.4" />
  </Svg>
)
export const IconBook = () => (
  <Svg>
    <path d="M12 6.5C10.2 5.2 7.8 4.7 4 5v12c3.8-.3 6.2.2 8 1.5m0-12c1.8-1.3 4.2-1.8 8-1.5v12c-3.8-.3-6.2.2-8 1.5m0-12v12" />
  </Svg>
)
export const IconHeart = () => (
  <Svg>
    <path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" />
  </Svg>
)
export const IconChart = () => (
  <Svg>
    <path d="M5 20V11M12 20V5M19 20v-6" />
  </Svg>
)
const IconChev = () => (
  <svg className="in-chev" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
)
const IconSliders = () => (
  <Svg>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </Svg>
)
const IconPlus = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
const IconCheck = () => (
  <Svg>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </Svg>
)
const IconLock = () => (
  <Svg>
    <rect x="5" y="11" width="14" height="9" rx="2.5" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </Svg>
)

const TABS = [
  ['Hoy', IconBook],
  ['Oración', IconHeart],
  ['Grupos', IconPeople],
  ['Progreso', IconChart],
]
function Tabs({ on }) {
  return (
    <div className="in-sc-tabs" aria-hidden="true">
      {TABS.map(([label, Icon], i) => (
        <span key={label} className={i === on ? 'in-on' : undefined}>
          <Icon />
          {label}
        </span>
      ))}
    </div>
  )
}

// El marco: teléfono + leyenda. `alt` es lo que oye el lector de pantalla;
// `caption` lo que lee quien mira (una frase corta de lo que muestra). `tab` marca la
// pestaña activa (omitirlo = sin barra de pestañas, como el modo foco de Orar ahora).
// `width` fija el ancho máximo en px (el teléfono escala entero, todo va en --u).
function DemoFrame({ alt, caption, time = '7:12', tab, width = 340, children }) {
  return (
    <figure className="in-demo in-static in-demo-fig" style={{ '--demo-w': `${width}px` }}>
      <div className="in-phone" role="img" aria-label={`Demo con datos de ejemplo. ${alt}`}>
        <div className="in-screen">
          <div className="in-sc">
            <div className="in-sc-status" aria-hidden="true">
              <span>{time}</span>
              <i />
            </div>
            {children}
            {tab != null && <Tabs on={tab} />}
          </div>
        </div>
      </div>
      <figcaption className="in-demo-cap">
        <b>{caption}</b>
        <span>Demo con datos de ejemplo</span>
      </figcaption>
    </figure>
  )
}

// ── Hoy ────────────────────────────────────────────────────────────────

// Los pasajes del día en la serif de la marca: la cita y, si son varios
// capítulos, el libro con un botón por cada uno (PassageList). Son referencias: el texto queda en la Biblia de papel.
function Passages({ refs }) {
  return (
    <div className="in-sc-pass">
      {refs.map(([book, ...chapters]) => (
        <Fragment key={book}>
          <p>
            {book}
            {chapters.length === 1 && ` ${chapters[0]}`}
          </p>
          {chapters.length > 1 && (
            <div className="in-sc-chs">
              {chapters.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
          )}
        </Fragment>
      ))}
    </div>
  )
}

function ReadingCard({ plan, day, refs, hint }) {
  return (
    <div className="in-sc-card">
      <div className="in-sc-plan">
        {plan} · Día {day}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </div>
      <Passages refs={refs} />
      {hint && <p className="in-sc-hint">{hint}</p>}
    </div>
  )
}

function Greeting() {
  return (
    <div className="in-sc-greet">
      <span>Buen día, Lucía</span>
      <IconSliders />
    </div>
  )
}

function MarkBar() {
  return (
    <div className="in-sc-bar">
      <div className="in-btn-mark">
        <span className="in-b-before">Marcar como leído</span>
      </div>
    </div>
  )
}

// Fila de un grupo en «También hoy»: ícono y nombre, los pasajes debajo y a la
// derecha el día del plan del grupo (TodayExtraRows).
function GroupRow({ name, refs, meta }) {
  return (
    <div className="in-sc-row in-sc-grow">
      <span>
        <b>
          <IconPeople />
          {name}
        </b>
        <small>{refs}</small>
      </span>
      <span className="in-sc-meta">{meta}</span>
      <IconChev />
    </div>
  )
}

// Fila de un material de la Biblioteca: su portada, el nombre y por dónde va.
function MaterialRow({ name, meta, slug }) {
  return (
    <div className="in-sc-row in-sc-mrow">
      <span className="in-sc-cover" aria-hidden="true" style={{ background: materialTheme(slug).c }} />
      <span>
        <b>{name}</b>
        <small>{meta}</small>
      </span>
    </div>
  )
}

// Hoy con la lectura del grupo debajo de la propia (lo que ve cada miembro).
export function HoyConGruposDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={0}
      caption="Hoy: tu lectura y, debajo, la de cada grupo."
      alt="Pantalla Hoy: arriba tu lectura personal, los capítulos 8 a 11 de Génesis, y debajo, en «También hoy», la lectura de dos grupos con el día de su plan y un material de la Biblioteca."
    >
      <div className="in-sc-body in-fade">
        <Greeting />
        <ReadingCard
          plan="Cronológico"
          day={14}
          refs={[['Génesis', 8, 9, 10, 11]]}
        />
        <div className="in-sc-extras">
          <p className="in-sc-label">También hoy</p>
          <div className="in-sc-rows">
            <GroupRow name="Grupo de los martes" refs="Proverbios 3" meta="Día 3 de 31" />
            <GroupRow name="Jóvenes" refs="Marcos 4" meta="Día 4 de 16" />
            <MaterialRow slug="heidelberg" name="Catecismo de Heidelberg" meta="Pregunta 28 de 129" />
          </div>
        </div>
      </div>
      <MarkBar />
    </DemoFrame>
  )
}

// ── Grupo ──────────────────────────────────────────────────────────────

function Avatars({ initials }) {
  return (
    <span className="in-sc-avs" aria-hidden="true">
      {initials.map((x) => (
        <i key={x}>{x}</i>
      ))}
    </span>
  )
}

// La sala del grupo vista por quien lidera: qué leemos hoy y por quién oramos.
export function SalaGrupoDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={2}
      time="20:30"
      caption="La sala del grupo: qué leemos hoy y por quién oramos."
      alt="Sala del grupo de los martes, de cinco personas que se juntan cada semana: la lectura de hoy, Proverbios 3, con «Vos y 4 más leyeron hoy», y dos pedidos de oración compartidos."
    >
      <div className="in-sc-body in-fade">
        <div className="in-sc-back">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
          Grupos
        </div>
        <div className="in-sc-hd">
          <h2 className="in-sc-title">
            <span>Grupo de los martes</span>
          </h2>
          <span className="in-sc-gear">
            <GearIcon />
          </span>
        </div>
        <p className="in-sc-meta2">5 personas · cada semana ›</p>

        <div className="in-sc-sec">
          <p className="in-sc-sl">Leemos hoy</p>
        </div>
        <div className="in-sc-c in-sc-pad">
          <div className="in-sc-pass" style={{ marginTop: 0 }}>
            <p>
              Proverbios <span>3</span>
            </p>
          </div>
          <p className="in-sc-ps">Día 3 de 31 · Proverbios en 31 días ›</p>
          <p className="in-sc-readers">
            <Avatars initials={['M', 'S', 'T', 'V']} />
            Vos y 4 más leyeron hoy
          </p>
          <p className="in-sc-ok">
            <IconCheck />
            Leído
          </p>
        </div>

        <div className="in-sc-sec">
          <p className="in-sc-sl">Oramos por</p>
          <span className="in-sc-act">
            <IconPlus />
            Pedido
          </span>
        </div>
        <div className="in-sc-c">
          <div>
            <div className="in-sc-pr">
              <p className="in-sc-pt">Sabiduría para una decisión importante</p>
              <p className="in-sc-pd">Se viene un cambio en el trabajo y no sé qué camino tomar.</p>
              <div className="in-sc-pf">
                <span>
                  Mateo ·
                  <Avatars initials={['S', 'T']} />2 orando
                </span>
                <span className="in-sc-pill">Orar</span>
              </div>
            </div>
          </div>
          <div>
            <div className="in-sc-pr">
              <p className="in-sc-pt">Salud de mi mamá</p>
              <p className="in-sc-pd">Esta semana le hacen unos estudios.</p>
              <div className="in-sc-pf">
                <span>Sofía · nadie todavía</span>
                <span className="in-sc-pill">Orar</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DemoFrame>
  )
}

const WEEK = ['S', 'D', 'L', 'M', 'M', 'J', 'V'] // siete días terminando hoy (viernes)
const MEMBERS = [
  { name: 'Lucía', me: true, week: [1, 1, 0, 1, 1, 1, 1] },
  { name: 'Mateo', week: [1, 1, 1, 1, 0, 1, 1] },
  { name: 'Sofía', week: [0, 1, 1, 0, 1, 1, 1] },
  { name: 'Tomás', week: [0, 0, 1, 1, 0, 0, 0] },
  { name: 'Valentina', week: [1, 1, 1, 1, 1, 1, 1] },
]

// Lo que ve solo quien lidera, en Administrar (el engranaje del grupo): la lectura
// de los últimos siete días de cada miembro que la comparte y el resumen de oración.
export function PulsoLiderDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={2}
      time="20:31"
      caption="Solo para vos: los últimos siete días de lectura de cada miembro."
      alt="Administrar el grupo, solo para quien lidera: nombre, reunión, plan y código, y debajo una grilla con los últimos siete días de lectura de Lucía, Mateo, Sofía, Tomás y Valentina y un resumen de oración con tres pedidos activos y dos respondidos."
    >
      <div className="in-sc-body in-fade">
        <h2 className="in-sc-title" style={{ marginTop: 'calc(6*var(--u))' }}>
          <span>Administrar</span>
        </h2>
        <div className="in-sc-sec">
          <p className="in-sc-sl">El grupo</p>
        </div>
        <div className="in-sc-c">
          {[
            ['Nombre', 'Grupo de los martes'],
            ['Reunión', 'cada semana'],
            ['Plan', 'Proverbios en 31 días'],
          ].map(([k, v]) => (
            <div key={k} className="in-sc-kv">
              <span>{k}</span>
              <em>{v} ›</em>
            </div>
          ))}
        </div>

        <div className="in-sc-sec">
          <div className="in-sc-lock">
            <IconLock />
            <p className="in-sc-sl">Para acompañar</p>
          </div>
        </div>
        <div className="in-sc-c">
          <div className="in-sc-pad">
            <p className="in-sc-ps">Lectura de la semana</p>
            <div className="in-sc-week">
              <div className="in-sc-wr">
                <span />
                <div className="in-sc-dots">
                  {WEEK.map((d, i) => (
                    <i key={i} className={`in-L ${i === 6 ? 'in-now' : ''}`}>
                      {d}
                    </i>
                  ))}
                </div>
              </div>
              {MEMBERS.map((m) => (
                <div key={m.name} className="in-sc-wr">
                  <span>
                    {m.name}
                    {m.me && <em> (vos)</em>}
                  </span>
                  <div className="in-sc-dots">
                    {m.week.map((r, i) => (
                      <i key={i} className={r ? 'in-r' : undefined} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="in-sc-note">
              Cada punto es un día en que esa persona marcó su lectura. Solo aparecen quienes comparten.
            </p>
          </div>
          <div className="in-sc-pad">
            <p className="in-sc-ps">Oración del grupo</p>
            <div className="in-sc-stats">
              <div>
                <b>3</b>
                <span>Pedidos activos</span>
              </div>
              <div>
                <b>2</b>
                <span>Respondidos</span>
              </div>
              <div>
                <b>4</b>
                <span>Orando esta semana</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DemoFrame>
  )
}
