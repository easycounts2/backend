/**
 * Textos de la app en castellano de España.
 * Todos los textos visibles salen de aquí, para poder revisarlos y traducirlos (catalán, inglés…) más adelante.
 */
export const es = {
  brand: { name: 'EasyCounts', claim: 'Comparte gastos, no tensiones.' },
  welcome: {
    title: 'Las cuentas claras, sin tener que pedirlas',
    body: 'Conecta tu banco, comparte los gastos con tu grupo y que cada uno vea lo suyo. Sin hojas de cálculo ni mensajes incómodos.',
    create: 'Crear cuenta',
    login: 'Ya tengo cuenta',
    legal: 'Al continuar aceptas las Condiciones y la Política de privacidad.',
  },
  tabs: { groups: 'Grupos', movements: 'Movimientos', activity: 'Actividad', profile: 'Perfil' },
  groups: {
    title: 'Tus grupos',
    emptyTitle: 'Aún no tienes grupos',
    emptyBody: 'Crea uno para el piso, la pareja, un viaje o la coparentalidad, e invita a los demás con un enlace.',
    create: 'Crear grupo',
  },
  movements: {
    title: 'Movimientos',
    emptyTitle: 'Conecta tu banco',
    emptyBody:
      'Verás aquí tus cargos y podrás compartir cualquiera con un grupo en un toque. Solo lectura: EasyCounts nunca mueve tu dinero.',
    connect: 'Conectar banco',
  },
  activity: {
    title: 'Actividad',
    emptyTitle: 'Todo tranquilo',
    emptyBody: 'Aquí aparecerán los gastos nuevos, las aprobaciones pendientes y los pagos entre vosotros.',
  },
  profile: { title: 'Perfil', localMode: 'Modo local: la app aún no está conectada a Supabase.' },
  common: { comingSoon: 'En desarrollo' },
} as const;

export const t = es;
