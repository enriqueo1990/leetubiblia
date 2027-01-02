// Lo que una pantalla necesita tener a mano para pintarse en el mismo instante en que se
// abre. Cada módulo anota acá su cargador al bajarse; así quien navega (routeImports.js)
// lo puede pedir antes de tiempo sin traer ese módulo al arranque de la app.
//   { [nombre]: { peek(id) → el dato o undefined, load(id) → promesa } }
export const pageData = {}
