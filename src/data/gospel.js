// «¿Quién es Jesús?» (/quien-es-jesus): el evangelio para alguien que todavía no cree. El
// texto sale de los sermones de Enrique y lo revisó y editó él (2027-01-02): no se cambia
// una palabra sin su visto bueno. Solo en español.
//   hue   color de la pantalla (src/lib/coverHues.js)
//   art   su ilustración (src/components/gospelArt.js)
//   ref   lo que se busca en una Biblia; `href` lo abre en YouVersion (NBLA), al pasaje exacto
const bible = (passage) => `https://www.bible.com/bible/103/${passage}.NBLA`

export const GOSPEL_INTRO = {
  title: '¿Quién es Jesús?',
  hue: 'blue',
  art: 'path',
  text: [
    'Para algunos, Jesús es el Hijo de Dios. Para otros, fue un buen maestro que murió injustamente. Y hasta algunos lo ven como un aguafiestas. ¿Y para vos?',
    'Es la pregunta más importante que vas a responder. Esto es lo que la Biblia cuenta de él, en cinco partes cortas.',
  ],
}

export const GOSPEL_STEPS = [
  {
    title: 'Dios te hizo',
    hue: 'teal',
    art: 'creation',
    text: [
      'No estás acá por casualidad. Dios te creó, y te creó a su imagen. Por eso tu vida vale, sin importar lo que hayas hecho o lo que otros digan de vos.',
      'Dios es amor. También es santo y justo: el mal no le da lo mismo. Y te hizo para que lo conozcas y vivas con él.',
    ],
    ref: 'Génesis, capítulo 1, versículos 26 al 31',
    href: bible('GEN.1.26-31'),
  },
  {
    title: 'Algo se rompió',
    hue: 'night',
    art: 'broken',
    text: [
      'Todos le dimos la espalda a Dios. Vivimos como si él no existiera y como si cada uno fuera su propio dios. La Biblia llama a eso pecado, y nadie queda afuera, tampoco los religiosos que piensan que por hacer ciertas cosas limpian sus faltas.',
      'No es algo menor. Nos separa de Dios, que es quien da la vida, y nos hace culpables ante él. Dios es justo, y un día va a juzgar todo lo malo, también lo nuestro. Lo que merecemos es su castigo: el infierno, un sufrimiento real y sin final. Es duro de leer, pero es la verdad, y Jesús mismo nos lo advirtió.',
      'Tratar de ser mejores no lo arregla. Es como ponerle un parche a una mancha: la tapa, pero la mancha sigue ahí.',
    ],
    ref: 'Romanos, capítulo 3, versículos 10 al 24',
    href: bible('ROM.3.10-24'),
  },
  {
    title: 'Pero Dios vino a buscarnos',
    hue: 'violet',
    art: 'bethlehem',
    text: [
      'La historia podía terminar ahí. Pero Dios no nos dejó así: envió a Jesús.',
      'Jesús no es solamente un maestro que dijo cosas lindas. Es el Hijo de Dios, Dios hecho hombre. Nació, vivió entre nosotros y nunca pecó.',
      'Se acercó a los que nadie quería cerca y comió con ellos. Dijo que los que necesitan médico no son los sanos sino los enfermos, y que él vino a llamar a los pecadores para que vuelvan a Dios.',
    ],
    ref: 'Lucas, capítulo 5, versículos 17 al 32',
    href: bible('LUK.5.17-32'),
  },
  {
    title: 'Murió y resucitó',
    hue: 'coral',
    art: 'risen',
    text: [
      'Dios es justo, y no hace como si el mal no importara. Dios es amor, y no quiso dejarnos perdidos. En la cruz se ven las dos cosas.',
      'Jesús, que nunca hizo nada malo, murió ahí en nuestro lugar: recibió el castigo que merecíamos nosotros. Nadie lo obligó; se entregó por amor.',
      'Al tercer día resucitó. No es un cuento: lo contaron personas que lo vieron vivo, y algunas dieron la vida por no callarlo. Hoy Jesús vive y es Señor de todo. Los que confían en él van a vivir con él para siempre.',
    ],
    ref: '1 Corintios, capítulo 15, versículos 3 al 7',
    href: bible('1CO.15.3-7'),
  },
  {
    title: 'Es un regalo',
    hue: 'green',
    art: 'gift',
    text: [
      'El perdón de Dios no se gana portándose bien ni yendo a la iglesia. Es un regalo, y se recibe confiando en Jesús.',
      'Podés mirar una silla y decir que aguanta; confiar es sentarte. Confiar en Jesús es dejar de apoyarte en lo que hacés vos y apoyar todo tu peso en él.',
      'Quien confía en él cambia de rumbo: deja de vivir a su manera y vuelve a Dios. La Biblia lo llama arrepentirse. No es el precio del regalo, pero cuesta: ahora Jesús dirige tu vida. Podés confiársela: él dio la suya por nosotros.',
      'No hace falta que ordenes tu vida antes de venir. Él recibe a cualquiera que viene a él, y lo va cambiando.',
    ],
    ref: 'Efesios, capítulo 2, versículos 4 al 10',
    href: bible('EPH.2.4-10'),
  },
]

export const GOSPEL_END = {
  title: '¿Y vos, quién decís que es Jesús?',
  hue: 'blue',
  art: 'door',
  text: [
    { p: 'Jesús les hizo esa pregunta a los que lo seguían. Nadie la puede responder por vos, ni siquiera tu familia.' },
    {
      lead: 'Si todavía no sabés qué creer:',
      p: 'pedile a Dios que te muestre quién es Jesús, y conocelo en Marcos, un relato de su vida que está en la Biblia.',
    },
    {
      lead: 'Si querés confiar en él:',
      p: 'podés decírselo ahora mismo, con tus palabras. Contale que le diste la espalda y pedile perdón. Decile que confiás en él, porque murió y resucitó por vos, y que querés seguirlo. No hay palabras mágicas: el que salva es Jesús, no la oración.',
    },
    { p: 'Y no sigas por tu cuenta: hablá con alguien que siga a Jesús y buscá una iglesia donde se enseñe la Biblia.' },
  ],
  ref: 'Marcos, capítulo 8, versículos 27 al 31',
  href: bible('MRK.8.27-31'),
}

// Lo que se ve al mandar el enlace y en los buscadores (vite.config.js).
export const GOSPEL_META = {
  title: '¿Quién es Jesús?',
  description: 'Es la pregunta más importante que vas a responder. Lo que la Biblia cuenta de él, en cinco partes cortas. Se abre sin crear una cuenta.',
  url: 'https://leetubiblia.com/quien-es-jesus',
}
