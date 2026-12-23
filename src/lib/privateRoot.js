// Import de la app privada, compartido entre el lazy() de Root.jsx y la precarga
// de main.jsx (misma función = mismo módulo, no se baja dos veces).
export const importPrivateRoot = () => import('../PrivateRoot.jsx')
