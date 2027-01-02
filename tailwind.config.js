/** @type {import('tailwindcss').Config} */
// Los colores se exponen como tokens semánticos que apuntan a CSS variables
// definidas en src/styles/tokens.css. Así el modo claro/oscuro y los 6 acentos
// sepia se conmutan sin recompilar: solo cambian las variables en :root.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // Tailwind lee un `if (!btn)` del código como la clase «!btn» y duplica las
  // reglas de .btn con !important (y rompe sus `:not(.btn)`).
  blocklist: ['!btn', '!card'],
  theme: {
    extend: {
      colors: {
        app: 'var(--bg-app)',
        surface: 'var(--surface)',
        'surface-alt': 'var(--surface-alt)',
        'segment-track': 'var(--segment-track)',
        'segment-active': 'var(--segment-active)',
        ink: 'var(--text-primary)',
        'ink-soft': 'var(--text-soft)',
        hairline: 'var(--hairline)',
        'control-border': 'var(--control-border)',
        placeholder: 'var(--placeholder)',
        accent: 'var(--accent)',
        'accent-action': 'var(--accent-action)',
        'accent-ink': 'var(--accent-ink)',
        'accent-tint': 'var(--accent-tint)',
        'accent-tint-nav': 'var(--accent-tint-nav)',
        'on-accent': 'var(--on-accent)',
        scrim: 'var(--scrim)',
        danger: 'var(--danger)',
      },
      // Escala tipográfica del canon (2026-12-07). Solo tamaño: el interlineado
      // lo pone cada lugar (leading-*), igual que con los text-[…] de antes.
      // Pisos: 13 px para datos, 15 px para acciones.
      fontSize: {
        screen: ['2.125rem', { lineHeight: '1.12', letterSpacing: '-0.028em' }], // 34 · título de pantalla
        detail: '1.5rem', // 24 · título de detalle
        section: '1.25rem', // 20 · título de sección / EmptyState
        row: '1.0625rem', // 17 · título de fila, botón
        callout: '1rem', // 16 · campos (iOS no hace zoom desde 16), filas de Ajustes, subtítulos e intros
        body: '0.9375rem', // 15 · cuerpo funcional, acciones de texto
        meta: '0.875rem', // 14 · metadata de fila
        label: '0.8125rem', // 13 · rótulo en mayúsculas, piso de datos
        caption: '0.75rem', // 12 · rótulo de pestaña (debajo del piso: solo ahí)
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"Inter"',
          'system-ui',
          'sans-serif',
        ],
      },
      // Escala de radios (2026-12-07): cover 6 · pill 8 · inner 10 (dentro de
      // un riel o lista: Segmented, Sidebar, mosaicos de ícono chicos) · input
      // 14 · card 20 · container 24 · full. Concéntricos: 14 − 4 = 10.
      borderRadius: {
        cover: '6px',
        pill: '8px',
        inner: '10px',
        input: '14px',
        card: '20px',
        container: '24px',
      },
      maxWidth: {
        content: '600px',
        'content-wide': '620px',
      },
      // Movimiento (tokens.css, «Movimiento»): duration-fast/base/sheet/exit/
      // moment/nav y ease-out/standard/spring/pop. `out` pisa el de Tailwind a
      // propósito: en la app hay una sola curva para lo que aparece y lo que se va.
      transitionDuration: {
        fast: 'var(--dur-fast)',
        base: 'var(--dur-base)',
        nav: 'var(--dur-nav)',
        sheet: 'var(--dur-sheet)',
        exit: 'var(--dur-exit)',
        moment: 'var(--dur-moment)',
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        standard: 'var(--ease-standard)',
        spring: 'var(--ease-spring)',
        pop: 'var(--ease-pop)',
      },
      // `transition-colors` también suaviza el atenuado al soltar el dedo (index.css).
      transitionProperty: {
        colors: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity',
      },
      // Esqueletos: esperan un instante antes de verse. Con buena señal los datos llegan
      // primero y no hay parpadeo.
      keyframes: {
        'skeleton-in': { from: { opacity: 0 } },
        'skeleton-pulse': { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0.55 } },
      },
      animation: {
        pulse: 'skeleton-in var(--dur-base) 140ms var(--ease-standard) backwards, skeleton-pulse 1.8s 380ms ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
