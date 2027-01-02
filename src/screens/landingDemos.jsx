import { DEMO_CSS } from './demoStyles.js'
import { PS_CSS } from './phoneShotStyles.js'
import { GearIcon } from '../components/icons.jsx'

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
const IconBooks = () => (
  <Svg>
    <path d="M5 4h4v16H5zM9 7h4v13H9zM13.6 7.7l3.7-1 3.3 12.2-3.8 1z" />
  </Svg>
)
const TABS = [
  ['Hoy', IconBook],
  ['Lecturas', IconBooks],
  ['Oración', IconHeart],
  ['Grupos', IconPeople],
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
function DemoFrame({ alt, caption, time = '7:12', tab, width = 340, cover = false, children }) {
  return (
    <figure className="in-demo in-static in-demo-fig" style={{ '--demo-w': `${width}px` }}>
      <div className="in-phone" role="img" aria-label={`Demo con datos de ejemplo. ${alt}`}>
        <div className="in-screen">
          <div className={cover ? 'in-sc in-sc-cov' : 'in-sc'}>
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

// La lectura abierta sobre la tapa (Hoy.jsx): de borde a borde, con el saludo, la cita,
// una casilla por capítulo, el botón y la cinta en el canto de las hojas. `at`: dónde
// cae la cinta (0–1), como ribbonPlaces. Solo referencias: el texto queda en la Biblia
// de papel.
function CoverReading({ plan, day, book, chapters, at }) {
  return (
    <div className="in-sc-tapa">
      <div className="in-sc-greet">
        <span>Buen día, Lucía</span>
        <GearIcon />
      </div>
      <div className="in-sc-plan">
        {plan} · Día {day}
        <IconChev />
      </div>
      <p className="in-sc-book">{book}</p>
      <div className="in-sc-cells">
        {chapters.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      <div className="in-sc-markbtn">Marcar como leído</div>
      <div className="in-sc-hojas" aria-hidden="true">
        <i style={{ left: `calc(20*var(--u) + (100% - 58*var(--u)) * ${at})` }} />
      </div>
    </div>
  )
}

// Fila de «También hoy» (TodayExtraRows): el nombre y, debajo, lo que toca.
function DayRow({ name, step }) {
  return (
    <div className="in-sc-day">
      <span>
        <b>{name}</b>
        <small>{step}</small>
      </span>
      <IconChev />
    </div>
  )
}

// Hoy con la lectura del grupo debajo de la propia (lo que ve cada miembro).
export function HoyConGruposDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={0}
      cover
      caption="Hoy: tu lectura y, debajo, la de cada grupo."
      alt="Pantalla Hoy: arriba, sobre una tapa azul, tu lectura personal, los capítulos 8 a 11 de Génesis, con el botón Marcar como leído; debajo, en «También hoy», la lectura de dos grupos y un material de la Biblioteca."
    >
      <div className="in-sc-body in-fade">
        <CoverReading plan="Cronológico" day={14} book="Génesis" chapters={[8, 9, 10, 11]} at={0.01} />
        <div className="in-sc-sec in-sc-also">
          <p className="in-sc-dayt">También hoy</p>
        </div>
        <div className="in-sc-days">
          <DayRow name="Grupo de los martes" step="Proverbios 3" />
          <DayRow name="Jóvenes" step="Marcos 4" />
          <DayRow name="Catecismo de Heidelberg" step="Pregunta 28 de 129" />
        </div>
      </div>
    </DemoFrame>
  )
}

// ── Grupo ──────────────────────────────────────────────────────────────

// La sala del grupo vista por quien lidera: qué leemos hoy y por quién oramos.
export function SalaGrupoDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={3}
      time="20:30"
      caption="La sala del grupo: leemos juntos y oramos juntos."
      alt="Sala del grupo de los martes, de cinco personas: «Hoy leíste Proverbios 3», las caras de quienes ya leyeron, vos, Mateo y Sofía, y dos pedidos de oración compartidos."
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
        <p className="in-sc-meta2">5 personas ›</p>

        <div className="in-sc-sec">
          <p className="in-sc-dayt">Leemos juntos</p>
        </div>
        <div className="in-sc-read">
          <div>
            <b>Hoy leíste Proverbios 3</b>
            <small>Hoy ya leímos</small>
          </div>
        </div>
        <div className="in-sc-who">
          {['Vos', 'Mateo', 'Sofía'].map((name) => (
            <span key={name}>
              <i className="in-sc-av" aria-hidden="true">
                {name === 'Vos' ? 'A' : name[0]}
                <em>
                  <IconCheck />
                </em>
              </i>
              {name}
            </span>
          ))}
        </div>

        <div className="in-sc-sec">
          <p className="in-sc-dayt">Oramos juntos</p>
          <span className="in-sc-act">
            <IconPlus />
            Pedido
          </span>
        </div>
        <div className="in-sc-markbtn in-sc-pray">Orar por el grupo</div>
        <div className="in-sc-list">
          {[
            ['Sabiduría para una decisión importante', 'Mateo. Oran 2 personas.', 'M'],
            ['Salud de mi mamá', 'Sofía', 'S'],
          ].map(([title, meta, initial]) => (
            <div key={title} className="in-sc-pr">
              <i className="in-sc-av" aria-hidden="true">
                {initial}
              </i>
              <span>
                <b>{title}</b>
                <small>{meta}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    </DemoFrame>
  )
}

const PEOPLE = [
  ['Mateo', 'En el grupo desde noviembre'],
  ['Sofía', 'En el grupo desde agosto'],
  ['Tomás', 'En el grupo desde noviembre'],
]

// Lo que ve solo quien lidera al tocar un nombre, en los ajustes del grupo.
export function PulsoLiderDemo({ width }) {
  return (
    <DemoFrame
      width={width}
      tab={3}
      time="20:31"
      caption="Solo para vos: tocás un nombre y acompañás a esa persona."
      alt="Las personas del grupo, con Mateo abierto: está desde noviembre, marcó su última lectura el lunes y se puede sumar a mis pedidos de oración."
    >
      <div className="in-sc-body in-fade">
        <div className="in-sc-back">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
          Grupo de los martes
        </div>
        <h2 className="in-sc-title" style={{ marginTop: 'calc(6*var(--u))' }}>
          <span>Ajustes del grupo</span>
        </h2>
        <div className="in-sc-sec">
          <p className="in-sc-dayt">Quiénes somos</p>
        </div>
        <div className="in-sc-list">
          {PEOPLE.map(([name, why]) => (
            <div key={name} className="in-sc-pr">
              <i className="in-sc-av" aria-hidden="true">
                {name[0]}
              </i>
              <span>
                <b>{name}</b>
                <small>{why}</small>
              </span>
            </div>
          ))}
        </div>
        <div className="in-sc-c in-sc-pad" style={{ marginTop: 'calc(12*var(--u))' }}>
          <p className="in-sc-dayt">Mateo</p>
          <p className="in-sc-ps">Marcó su última lectura el lunes.</p>
        </div>
      </div>
    </DemoFrame>
  )
}
