// Ayudas para leer un plan, escritas una sola vez y revisadas por Enrique (2027-01-02).
// No se generan ni se cambian solas: cada palabra pasó por su revisión. Solo en español.
//   intro   antes de empezar el plan        end   al terminarlo
//   days    una por día: where (dónde estamos), look (qué mirar), think (para pensar, al
//           terminar) y, en los capítulos que pueden asustar o doler, hard (si te cuesta)
export const PLAN_HELPS = {
  marcos: {
    intro: [
      'Marcos es uno de los cuatro Evangelios, los libros de la Biblia que cuentan la vida de Jesús. Es el más corto y va directo a los hechos: quién es Jesús y qué vino a hacer. Está al comienzo del Nuevo Testamento, después de Mateo.',
      'Leé un capítulo por vez, a tu ritmo. Si un día no podés, el capítulo te espera.',
    ],
    end: 'Terminaste un Evangelio entero. Viste a Jesús de cerca, por lo que hizo y por lo que dijo. Si querés creer en él, o te quedaron preguntas, hablá con un pastor o con alguien cristiano en quien confíes. Y si querés seguir leyendo, el próximo paso es «Primeros pasos con Jesús», con lecturas cortas.',
    days: [
      // Marcos 1
      {
        where: 'Marcos no cuenta el nacimiento de Jesús. Empieza con Juan el Bautista, que le prepara el camino, y con Jesús ya adulto.',
        look: 'Cómo reacciona la gente cuando Jesús habla y cuando sana.',
        think: '¿Qué te llama la atención de Jesús?',
        hard: 'Marcos habla de espíritus malos, o demonios. Si el tema te resulta extraño o te asusta, seguí leyendo: cada vez que aparecen, Jesús es más fuerte.',
      },
      // Marcos 2
      {
        where: 'Jesús vuelve a Capernaúm y la casa se llena. También empiezan las primeras críticas de los maestros religiosos.',
        look: 'Qué le dice Jesús al paralítico antes de sanarlo.',
        think: '¿Por qué habrá empezado por ahí?',
      },
      // Marcos 3
      {
        where: 'Jesús sana en sábado, el día de descanso, y algunos ya planean matarlo. Entre toda la gente que lo sigue, elige a doce.',
        look: 'Para qué elige Jesús a los doce.',
        think: 'De lo que encontraste, ¿qué te sorprende?',
        hard: 'Jesús habla de un pecado que no tiene perdón. Fijate que primero dice cuánto se puede perdonar. La advertencia es para quienes lo veían hacer el bien y decían que su poder venía del diablo. Si te preocupa haberlo cometido, eso mismo suele ser señal de que no lo hiciste. Si el miedo sigue, hablalo con un pastor o con alguien cristiano en quien confíes.',
      },
      // Marcos 4
      {
        where: 'Jesús enseña con parábolas, historias de la vida diaria que muestran cómo es todo cuando Dios gobierna. El día termina con una tormenta.',
        look: 'Qué se preguntan los discípulos cuando la tormenta se calma.',
        think: '¿Qué te da miedo hoy? Podés contárselo a Jesús.',
        hard: 'Jesús dice algo duro sobre los que oyen y no entienden. No te quedes ahí: a los que se acercan a preguntarle, les explica la historia del sembrador. Vos también podés preguntar.',
      },
      // Marcos 5
      {
        where: 'Tres encuentros: un hombre dominado por espíritus malos que vive entre tumbas, un padre con su hija muy grave y una mujer enferma desde hace doce años.',
        look: 'Cómo llega cada uno a Jesús y cómo termina su historia.',
        think: '¿Con cuál de los tres te identificás más hoy?',
        hard: 'Si perdiste a alguien que querés, la historia de la niña puede doler. No la leas como un reproche a tu fe. Mirá cómo Jesús acompaña a esa familia en su peor momento.',
      },
      // Marcos 6
      {
        where: 'En su propio pueblo no le creen. Jesús manda a los doce de a dos, y Marcos cuenta cómo mataron a Juan el Bautista.',
        look: 'Qué siente Jesús cuando ve a la multitud, y qué hace.',
        think: '¿Qué cambia saber que Jesús también te mira así?',
      },
      // Marcos 7
      {
        where: 'Unos líderes religiosos se quejan porque algunos discípulos comen sin lavarse las manos. No es por higiene: es una tradición religiosa. Después, Jesús va a tierra extranjera.',
        look: 'De dónde sale, según Jesús, lo que ensucia a una persona.',
        think: '¿Qué te gustaría que Dios cambie en vos?',
        hard: 'La comparación que Jesús le hace a la mujer extranjera puede sonar dura. Habla de un orden: primero Israel, después los demás pueblos. Ella no se va, Jesús valora su respuesta y su hija queda libre.',
      },
      // Marcos 8
      {
        where: 'Estás en la mitad del libro. Hasta acá la pregunta era quién es Jesús. Desde acá, Jesús empieza a contarles a los suyos lo que le va a pasar.',
        look: 'Qué responde Pedro sobre Jesús, y qué anuncia Jesús enseguida.',
        think: 'Si Jesús te preguntara quién es para vos, ¿qué le dirías hoy?',
        hard: 'Tomar la cruz no es buscar el sufrimiento ni aguantar que te maltraten. Es seguir a Jesús aunque cueste.',
      },
      // Marcos 9
      {
        where: 'Tres discípulos ven la gloria de Jesús en un monte. Al bajar, encuentran a un padre desesperado por su hijo.',
        look: 'Qué le contesta el padre a Jesús cuando Jesús le habla de creer.',
        think: '¿En qué te cuesta creer hoy? Podés decírselo a Dios con la misma sinceridad.',
        hard: 'Cuando Jesús habla de cortarse la mano, no pide que nadie se lastime. Exagera a propósito para mostrar lo serio que es el pecado, vivir de espaldas a Dios. También advierte sobre el infierno. Lo dice el mismo que, en este capítulo, anuncia que va a morir y resucitar.',
      },
      // Marcos 10
      {
        where: 'Jesús va camino a Jerusalén y sabe lo que le espera. En el camino recibe a los niños, habla con un hombre rico y dos discípulos le piden los mejores lugares. Lo que les responde es el centro de todo el libro.',
        look: 'Para qué vino el Hijo del Hombre, como Jesús se llama a sí mismo. Está en el versículo 45, justo antes de la historia del ciego.',
        think: 'Jesús vino a servir y a dar su vida en rescate. ¿Qué significa eso para vos hoy?',
        hard: 'El capítulo empieza hablando del divorcio. Si pasaste por uno, puede doler. Acá no está todo lo que la Biblia dice del tema, ni toda tu historia. No te alejes por eso: hablalo con un pastor o con alguien cristiano en quien confíes.',
      },
      // Marcos 11
      {
        where: 'Empieza la última semana. Jesús entra en Jerusalén y la gente lo recibe como a un rey.',
        look: 'Qué encuentra Jesús en el templo y qué hace.',
        think: 'Jesús une la oración con el perdón. ¿Hay alguien a quien te cueste perdonar? Perdonar no es hacer como si nada ni volver a ponerte en peligro. Podés empezar contándoselo a Dios.',
        hard: 'La higuera tenía hojas, pero no fruto. Marcos cuenta lo del templo en el medio, y muchos ven la misma advertencia: mucho por fuera y nada por dentro. Y si oraste por algo y no pasó, no lo leas como un reproche. En el capítulo 14 vas a ver orar al mismo Jesús.',
      },
      // Marcos 12
      {
        where: 'En el templo, Jesús cuenta una historia dura sobre los líderes religiosos. Después, varios grupos le hacen preguntas para hacerlo caer. Uno, en cambio, le pregunta de verdad.',
        look: 'Cuáles son, para Jesús, los dos mandamientos más importantes.',
        think: '¿Cómo se vería eso en tu día de hoy?',
      },
      // Marcos 13
      {
        where: 'Frente al templo, Jesús habla de tiempos difíciles y de su regreso. Es uno de los capítulos más difíciles del libro.',
        look: 'Qué les pide Jesús a sus discípulos una y otra vez.',
        think: '¿Qué cambia en tu día saber que Jesús va a volver?',
        hard: 'No hace falta entender cada señal, y los cristianos no coinciden en todos los detalles. Jesús pide no alarmarse, y dice que nadie sabe el día ni la hora. Si alguien te da una fecha, no le creas.',
      },
      // Marcos 14
      {
        where: 'Se acerca la cruz: la última cena, la oración en Getsemaní y el arresto. Es el capítulo más largo. Si querés leerlo en dos veces, un buen corte es antes del arresto, en el versículo 43.',
        look: 'Cómo ora Jesús cuando está angustiado.',
        think: 'Pedro prometió no fallar, y falló. ¿Qué le dirías a Jesús cuando sos vos quien falla? La historia de Pedro no termina acá.',
      },
      // Marcos 15
      {
        where: 'Jesús es juzgado, crucificado y sepultado. Leelo despacio.',
        look: 'Qué dice el centurión, el oficial romano que está frente a la cruz, cuando lo ve morir.',
        think: 'Jesús murió por nuestros pecados, para acercarnos a Dios. ¿Qué querés decirle?',
        hard: 'El grito de Jesús en la cruz es el comienzo del Salmo 22, una oración que empieza en la angustia y termina en confianza. Su dolor es real. Si querés, leé el salmo después.',
      },
      // Marcos 16
      {
        where: 'Pasó el día de descanso. Unas mujeres van a la tumba a ponerle perfumes al cuerpo de Jesús, como se acostumbraba.',
        look: 'Qué mensaje reciben las mujeres para llevar, y a quién se nombra aparte.',
        think: 'Acordate de lo que hizo esa persona en el capítulo 14. ¿Qué te dice que la nombren igual?',
        hard: 'Tu Biblia puede tener una nota sobre los versículos 9 al 20, porque no están en algunas de las copias más antiguas. Que Jesús resucitó ya está contado antes. Y lo de las serpientes y el veneno no es una invitación a ponerte en peligro.',
      },
    ],
  },
}
