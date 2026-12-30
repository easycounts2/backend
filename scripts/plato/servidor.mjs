/**
 * Plató de diseño: sirve la web exportada y un Supabase de mentira con datos INVENTADOS, para ver
 * y capturar las pantallas con grupo sin tocar el proyecto real. Solo para desarrollo.
 *
 *   EXPO_PUBLIC_SUPABASE_URL=http://localhost:8098 EXPO_PUBLIC_SUPABASE_ANON_KEY=plato-de-diseno-sin-secretos \
 *     npx expo export -p web --output-dir /tmp/plato
 *   node scripts/plato/servidor.mjs /tmp/plato
 *
 * La cookie `plato=<clave>.<pendiente|cadena|liquidar|aldia|vacio|invitado|peticion|portada|calendario>` elige los datos.
 */
import { createGzip } from 'node:zlib';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { extname, join, normalize } from 'node:path';

const root = process.argv[2] ?? '/tmp/plato';
const port = Number(process.argv[3] ?? 8098);
const ME = '00000000-0000-4000-8000-000000000001';
const at = (d) => `2026-12-${String(d).padStart(2, '0')}T10:00:00Z`;

const member = (group_id, id, display_name, user_id, role = 'member') => ({
  id,
  group_id,
  user_id,
  display_name,
  role,
  joined_at: at(1),
  left_at: null,
  default_basis_points: null,
});
const group = (id, name, kind, members, extra = {}) => ({
  id,
  name,
  kind,
  currency: 'EUR',
  requires_approval: true,
  auto_accept: false,
  decision_days: 7,
  archived_at: null,
  created_at: at(1),
  members,
  ...extra,
});

/** Reparto a partes iguales sin perder céntimos, como src/domain/split.ts. */
const equal = (total, ids) =>
  ids.map((member_id, i) => ({
    member_id,
    amount_cents: Math.floor(total / ids.length) + (i < total % ids.length ? 1 : 0),
    weight: null,
  }));

function expense(g, id, description, category, cents, payer, day, waiting = null) {
  const ids = g.members.map((m) => m.id);
  return {
    id,
    group_id: g.id,
    description,
    category,
    amount_cents: cents,
    currency: 'EUR',
    split: 'equal',
    status: waiting ? 'pending' : 'accepted',
    is_extraordinary: false,
    spent_at: at(day).slice(0, 10),
    note: null,
    version: 1,
    created_by: g.members.find((m) => m.id === payer).user_id,
    created_at: at(day),
    deleted_at: null,
    preapproval_id: null,
    receipt_path: null,
    approval_mode: 'ask',
    decide_by: waiting ? '2026-12-29T10:00:00Z' : null,
    doc_due: null,
    disputed_by: null,
    payers: [{ member_id: payer, amount_cents: cents }],
    shares: equal(cents, ids),
    approvals: ids
      .filter((m) => m !== payer)
      .map((m) => ({
        member_id: m,
        decision: m === waiting ? null : 'accepted',
        reason: null,
        decided_at: m === waiting ? null : at(day),
        by_silence: false,
      })),
    messages: [],
  };
}
const settlement = (g, id, from_member, to_member, amount_cents, day) => ({
  id,
  group_id: g.id,
  from_member,
  to_member,
  amount_cents,
  method: 'bizum',
  settled_on: at(day).slice(0, 10),
  note: null,
  created_by: ME,
  created_at: at(day),
  voided_at: null,
  void_reason: null,
  confirmed_at: null,
  confirmed_by: null,
});

function scene(name) {
  const profiles = [
    {
      id: ME,
      display_name: 'Alex',
      avatar_url: null,
      locale: 'es',
      default_currency: 'EUR',
      terms_accepted_at: at(1),
      privacy_accepted_at: at(1),
      consent_version: '2026-12-21',
      marketing_opt_in: false,
    },
  ];
  if (name === 'vacio')
    return { groups: [], expenses: [], settlements: [], profiles, group_invitations: [], group_join_requests: [] };
  const piso = group('piso', 'Piso Lavapiés', 'piso', [
    member('piso', 'p-alex', 'Alex', ME, 'owner'),
    member('piso', 'p-lucia', 'Lucía', 'u-lucia'),
    member('piso', 'p-marcos', 'Marcos', 'u-marcos'),
  ]);
  const viaje = group('lisboa', 'Lisboa', 'viaje', [
    member('lisboa', 'l-alex', 'Alex', ME, 'owner'),
    member('lisboa', 'l-nora', 'Nora', 'u-nora'),
  ]);
  const leo = group('leo', 'Cosas de Leo', 'coparentalidad', [
    member('leo', 'c-alex', 'Alex', ME, 'owner'),
    member('leo', 'c-irene', 'Irene', 'u-irene'),
  ]);
  const waiting = name === 'pendiente' || name === 'cadena' ? 'p-alex' : null;
  const expenses = [
    expense(piso, 'mercado', 'Mercado', 'supermercado', 8460, 'p-lucia', 21, waiting),
    expense(piso, 'luz', 'Luz de diciembre', 'casa', 9630, 'p-alex', 19),
    expense(piso, 'cena', 'Cena de vecinos', 'restaurantes', 7200, 'p-marcos', 17, name === 'cadena' ? 'p-alex' : null),
    expense(piso, 'internet', 'Internet', 'casa', 4500, 'p-alex', 12),
    expense(piso, 'limpieza', 'Limpieza', 'casa', 3600, 'p-lucia', 8),
    expense(piso, 'alquiler', 'Alquiler', 'alquiler', 129000, 'p-alex', 1),
    expense(viaje, 'hotel', 'Hotel', 'viajes', 18640, 'l-nora', 14),
    expense(leo, 'dentista', 'Dentista', 'salud', 6000, 'c-irene', 10),
  ];
  const settlements = [
    settlement(piso, 's1', 'p-lucia', 'p-alex', 43000, 3),
    settlement(piso, 's2', 'p-marcos', 'p-alex', 40000, 3),
    settlement(leo, 's3', 'c-alex', 'c-irene', 3000, 11),
  ];
  const group_budgets = [
    { id: 'b1', group_id: 'piso', category: null, amount_cents: 190000 },
    { id: 'b2', group_id: 'piso', category: 'supermercado', amount_cents: 32000 },
  ];
  const approval_rules = [
    ['r1', 'supermercado', 6000],
    ['r2', null, 2000],
  ].map(([id, category, max_amount_cents]) => ({
    id,
    group_id: 'piso',
    category,
    max_amount_cents,
    mode: 'preapproved',
    doc_days: null,
    created_at: at(1),
  }));
  const recurring_expenses = [
    ['x1', 'Alquiler', 129000, '2027-01-01'],
    ['x2', 'Internet', 4500, '2027-01-12'],
  ].map(([id, description, amount_cents, next_on]) => ({
    id,
    group_id: 'piso',
    description,
    amount_cents,
    next_on,
    category: null,
    frequency: 'monthly',
    payer_member: 'p-alex',
    created_by: ME,
    active: true,
    members: ['p-alex', 'p-lucia', 'p-marcos'],
    anchor_on: at(1).slice(0, 10),
    created_at: at(1),
  }));
  // «invitado»: Alex aún no está en «Los peques» y tiene un enlace que necesita aprobación.
  const peques = group('peques', 'Los peques', 'coparentalidad', [
    member('peques', 'q-irene', 'Irene', 'u-irene', 'owner'),
    member('peques', 'q-leo', 'Leo', null),
  ]);
  const db = {
    invited: name === 'invitado' ? peques : null,
    group_invitations: [],
    // «peticion»: alguien ha pedido entrar en Cosas de Leo.
    group_join_requests:
      name === 'peticion'
        ? [
            {
              id: 'pet',
              group_id: 'leo',
              user_id: 'u-abuela',
              display_name: 'Carmen',
              role: 'member',
              status: 'pending',
              created_at: at(21),
            },
          ]
        : [],
    groups: [piso, viaje, leo],
    expenses,
    settlements,
    profiles,
    group_budgets,
    approval_rules,
    recurring_expenses,
    // Escenas del informe: alguien de fuera pide ver el historial y, después, ya puede.
    mediator_grants: ['mediador', 'mediador-activo'].includes(name)
      ? [
          {
            id: 'm1',
            group_id: 'piso',
            label: 'Laura Gómez',
            days: 7,
            created_at: at(21),
            activated_at: name === 'mediador' ? null : at(21),
            expires_at: name === 'mediador' ? null : '2099-01-01T10:00:00Z',
            revoked_at: null,
            approvals: [{ member_id: 'p-alex' }],
            accesses: [{ count: 0 }],
          },
        ]
      : [],
  };
  // Marcos debe 69,30 €: 60 a Alex y 9,30 a Lucía.
  if (name === 'portada' || name === 'calendario') {
    profiles[0].display_name = 'Eva';
    const all = { ...covers(db), personal: personal() };
    return name === 'portada' ? all : dated(all);
  }
  if (name === 'aldia')
    settlements.push(
      settlement(piso, 's4', 'p-marcos', 'p-alex', 6000, 22),
      settlement(piso, 's5', 'p-marcos', 'p-lucia', 930, 22),
    );
  return db;
}

function balances(db, g) {
  const live = db.expenses.filter((e) => e.group_id === g && e.status === 'accepted');
  const paid = db.settlements.filter((s) => s.group_id === g && !s.voided_at);
  return db.groups
    .find((x) => x.id === g)
    .members.map(({ id }) => {
      const sum = (list, key, f = 'amount_cents') => list.filter((x) => x[key] === id).reduce((a, x) => a + x[f], 0);
      const p = sum(
        live.flatMap((e) => e.payers),
        'member_id',
      );
      const o = sum(
        live.flatMap((e) => e.shares),
        'member_id',
      );
      const s = sum(paid, 'from_member') - sum(paid, 'to_member');
      return { member_id: id, paid_cents: p, owed_cents: o, settled_cents: s, net_cents: p - o + s };
    });
}

/** Un año de finanzas inventadas: nómina, fijos, compras sueltas, dos límites y dos metas. */
function personal() {
  const fixed = (id, kind, concept, amount_cents, category, every, anchor_on) => ({
    id,
    kind,
    concept,
    amount_cents,
    currency: 'EUR',
    category,
    every,
    anchor_on,
    starts_on: anchor_on,
    ends_on: null,
  });
  const entry = (id, concept, amount_cents, category, on_date, kind = 'gasto') => ({
    id,
    kind,
    concept,
    amount_cents,
    currency: 'EUR',
    category,
    on_date,
    fixed_id: null,
    fixed_on: null,
  });
  const goal = (id, name, target_cents, by_date, saved_cents) => ({
    id,
    name,
    target_cents,
    currency: 'EUR',
    by_date,
    archived: false,
    saved_cents,
  });
  const past = [7, 8, 9, 10, 11].map((m, i) =>
    entry(
      `p${m}`,
      'Compras del mes',
      [31250, 48900, 22075, 35600, 41980][i],
      'ropa',
      `2026-${String(m).padStart(2, '0')}-14`,
    ),
  );
  return {
    entries: [
      entry('a1', 'Zapatillas', 7490, 'ropa', '2026-12-16'),
      entry('a2', 'Cena con Marta', 2860, 'restaurantes', '2026-12-13'),
      entry('a3', 'Dentista', 5500, 'salud', '2026-12-09'),
      entry('a4', 'Venta de la bici', 12000, null, '2026-12-06', 'ingreso'),
      ...past.reverse(),
    ],
    fixed: [
      fixed('f1', 'ingreso', 'Nómina', 264000, null, 'mes', '2026-07-01'),
      fixed('f2', 'gasto', 'Gimnasio', 3490, 'salud', 'mes', '2026-07-03'),
      fixed('f3', 'gasto', 'Abono transporte', 3270, 'transporte', 'mes', '2026-07-05'),
      fixed('f4', 'gasto', 'Seguro de la moto', 21600, 'transporte', 'ano', '2025-12-28'),
      fixed('f5', 'gasto', 'Móvil', 1500, 'casa', 'mes', '2026-07-22'),
    ],
    limits: [
      { category: 'ropa', currency: 'EUR', amount_cents: 10000 },
      { category: 'restaurantes', currency: 'EUR', amount_cents: 2500 },
    ],
    goals: [goal('m1', 'Colchón', 300000, '2027-09-30', 126000), goal('m2', 'Portátil', 110000, null, 27500)],
    aside: [
      { id: 'x1', goal_id: 'm1', amount_cents: 20000, on_date: '2026-12-02' },
      { id: 'x2', goal_id: 'm2', amount_cents: 7500, on_date: '2026-12-02' },
    ],
  };
}

/** «portada»: un grupo de cada tipo a mitad de mes (18/12), con lo que enseña su portada. Todo inventado. */
function covers(base) {
  const g = (id, name, kind, names) =>
    group(
      id,
      name,
      kind,
      names.map((n, i) => member(id, `${id}-${i}`, n, i ? `u-${n.toLowerCase()}` : ME, i ? 'member' : 'owner')),
    );
  const groups = [
    g('casa', 'Casa', 'pareja', ['Eva', 'Alex']),
    g('leo', 'Cosas de Leo', 'coparentalidad', ['Eva', 'Irene']),
    g('piso', 'Piso Lavapiés', 'piso', ['Eva', 'Lucía', 'Marcos']),
    g('familia', 'Los del pueblo', 'familia', ['Eva', 'Tomás', 'Julia', 'Pepa']),
    g('viaje', 'Lisboa en marzo', 'viaje', ['Eva', 'Nora', 'Iván']),
    g('amigos', 'Cenas de los jueves', 'amigos', ['Eva', 'Nora', 'Hugo']),
    g('evento', 'Boda de Nora', 'evento', ['Eva', 'Hugo', 'Iván']),
    g('otro', 'Huerto', 'otro', ['Eva', 'Nora', 'Hugo']),
    g('estreno', 'Asturias', 'viaje', ['Eva', 'Nora']),
  ];
  const by = Object.fromEntries(groups.map((x) => [x.id, x]));
  Object.assign(by.casa.members[0], { default_basis_points: 6000 });
  Object.assign(by.casa.members[1], { default_basis_points: 4000 });
  const e = (id, key, text, category, cents, payer, day, wait, extra = {}) => ({
    ...expense(by[id], `${id}-${key}`, text, category, cents, `${id}-${payer}`, day, wait ? `${id}-0` : null),
    ...extra,
  });
  const tique = { receipt_path: 'x/y.jpg' };
  const rules = [
    ['casa', 'internet', 'Internet', 3900, 0, '2026-12-22'],
    ['casa', 'agua', 'Agua', 2800, 1, '2026-12-28'],
    ['leo', 'comedor', 'Comedor', 11200, 1, '2027-01-04'],
    ['piso', 'luz', 'Luz', 7450, 0, '2026-12-23'],
    ['familia', 'casa', 'Seguro de la casa', 21000, 2, '2026-12-30'],
  ];
  return {
    ...base,
    groups,
    settlements: [],
    approval_rules: [],
    expenses: [
      e('casa', 'compra', 'Compra de la semana', 'supermercado', 8420, 1, 17, true, tique),
      e('casa', 'cine', 'Cine', 'ocio', 1500, 1, 15, true),
      e('casa', 'farmacia', 'Farmacia', 'salud', 4350, 1, 14, true, tique),
      e('casa', 'cena', 'Cena del sábado', 'restaurantes', 5600, 0, 12, false, tique),
      e('casa', 'alquiler', 'Alquiler', 'alquiler', 96200, 0, 1, false, { recurring_id: 'casa-alquiler' }),
      e('casa', 'regalos', 'Regalos', 'ocio', 38600, 1, 9),
      e('leo', 'dentista', 'Dentista', 'salud', 6000, 1, 16, true, { ...tique, child_id: 'h1' }),
      e('leo', 'libros', 'Libros', 'educacion', 8640, 0, 10, false, { child_id: 'h1' }),
      e('leo', 'natacion', 'Natación', 'ocio', 4200, 1, 5, false, { child_id: 'h2' }),
      e('leo', 'abrigo', 'Abrigo', 'ropa', 3990, 0, 3),
      e('piso', 'mercado', 'Mercado', 'supermercado', 8460, 1, 17, true),
      e('piso', 'limpieza', 'Limpieza', 'casa', 3600, 2, 8),
      e('piso', 'alquiler', 'Alquiler', 'alquiler', 129000, 0, 1, false, { recurring_id: 'piso-alquiler' }),
      e('piso', 'internet', 'Internet', 'casa', 4500, 2, 5, false, { recurring_id: 'piso-internet' }),
      e('familia', 'compra', 'Compra grande', 'supermercado', 18230, 1, 16),
      e('familia', 'gas', 'Gas', 'casa', 6420, 0, 11),
      e('viaje', 'vuelos', 'Vuelos', 'viajes', 41250, 0, 4),
      e('viaje', 'hotel', 'Hotel', 'viajes', 38600, 1, 6, true),
      e('viaje', 'tren', 'Tren del aeropuerto', 'transporte', 1950, 2, 16),
      e('viaje', 'comida', 'Comida en Alfama', 'restaurantes', 6475, 0, 17),
      e('viaje', 'museo', 'Museo', 'ocio', 3000, 1, 17),
      e('viaje', 'cafe', 'Café', 'restaurantes', 1085, 2, 18),
      e('amigos', 'bolos', 'Bolos', 'ocio', 4200, 1, 3),
      e('amigos', 'taxi', 'Taxi de vuelta', 'transporte', 1870, 0, 10),
      e('amigos', 'cena', 'Cena japonesa', 'restaurantes', 9630, 2, 10),
      e('evento', 'regalo', 'Regalo de boda', 'regalos', 24000, 0, 6),
      e('evento', 'flores', 'Flores', 'regalos', 8500, 2, 9),
      e('evento', 'cena', 'Cena de la víspera', 'restaurantes', 13200, 0, 12),
      e('otro', 'semillas', 'Semillas', 'otros', 2340, 1, 7),
      e('otro', 'riego', 'Riego', 'casa', 6180, 0, 11),
      e('evento', 'autobus', 'Autobús', 'transporte', 9000, 1, 13, true),
    ],
    recurring_expenses: rules.map(([group_id, id, description, amount_cents, payer, next_on]) => ({
      id: `${group_id}-${id}`,
      group_id,
      description,
      amount_cents,
      next_on,
      anchor_on: next_on,
      category: null,
      frequency: 'monthly',
      payer_member: `${group_id}-${payer}`,
      created_by: ME,
      active: true,
      members: by[group_id].members.map((m) => m.id),
      created_at: at(1),
    })),
    group_budgets: [
      { id: 'b1', group_id: 'familia', category: null, amount_cents: 60000 },
      { id: 'b2', group_id: 'familia', category: 'supermercado', amount_cents: 20000 },
    ],
    group_children: [
      { id: 'h1', group_id: 'leo', name: 'Leo', archived_at: null },
      { id: 'h2', group_id: 'leo', name: 'Mara', archived_at: null },
    ],
    expense_preapprovals: [
      {
        id: 'pre1',
        group_id: 'leo',
        requested_by_member: 'leo-1',
        description: 'Campamento de verano',
        category: null,
        max_amount_cents: 32000,
        note: null,
        status: 'pending',
        decided_by_member: null,
        decision_reason: null,
        created_at: at(16),
        decided_at: null,
      },
    ],
    goals: [
      ['m1', 'casa', 'Lisboa', 90000, 54000, 30000],
      ['m2', 'familia', 'Arreglar el tejado', 240000, 86000, 20000],
      ['m3', 'viaje', 'Coche de alquiler', 30000, 12000, 6000],
    ].map(([id, group_id, name, target_cents, saved_cents, mine_cents]) => ({
      id,
      group_id,
      name,
      target_cents,
      saved_cents,
      mine_cents,
    })),
  };
}

/** «calendario»: lo de «portada» con pagos, plazos, otros meses, otra divisa y un viaje archivado. Todo inventado. */
function dated(db) {
  const by = Object.fromEntries(db.groups.map((g) => [g.id, g]));
  const old = {
    ...group('roma', 'Roma', 'viaje', [
      member('roma', 'roma-0', 'Eva', ME, 'owner'),
      member('roma', 'roma-1', 'Nora', 'u-nora'),
    ]),
    archived_at: '2026-09-02T10:00:00Z',
  };
  const usa = {
    ...group('nyc', 'Nueva York', 'viaje', [
      member('nyc', 'nyc-0', 'Eva', ME, 'owner'),
      member('nyc', 'nyc-1', 'Hugo', 'u-hugo'),
    ]),
    currency: 'USD',
  };
  const e = (g, id, text, category, cents, payer, date, extra = {}) => ({
    ...expense(g, id, text, category, cents, `${g.id}-${payer}`, 1),
    spent_at: date,
    created_at: `${date}T10:00:00Z`,
    currency: g.currency,
    ...extra,
  });
  for (const x of db.expenses) if (x.decide_by) x.decide_by = '2026-12-22T10:00:00Z';
  const months = ['03', '04', '05', '06', '07', '08', '09', '10', '11'];
  db.groups.push(old, usa);
  db.expenses.push(
    ...months.map((m, i) =>
      e(by.casa, `alq-${m}`, 'Alquiler', 'alquiler', 96200, 0, `2026-${m}-01`, { recurring_id: `r${i}` }),
    ),
    ...months.map((m, i) => e(by.piso, `sup-${m}`, 'Mercado', 'supermercado', 9000 + i * 2311, 1, `2026-${m}-14`)),
    e(old, 'roma-hotel', 'Hotel en Roma', 'viajes', 48200, 1, '2026-08-20'),
    e(usa, 'nyc-taxi', 'Taxi', 'transporte', 6400, 1, '2026-12-14'),
  );
  db.settlements.push(
    { ...settlement(by.casa, 'cal-1', 'casa-1', 'casa-0', 24000, 15), created_by: 'u-alex' },
    settlement(by.piso, 'cal-2', 'piso-0', 'piso-1', 5200, 10),
    settlement(by.piso, 'cal-ajeno', 'piso-1', 'piso-2', 1111, 10),
  );
  return db;
}

/** Cada visita puede tener su copia: cookie `plato=<clave>.<escena>`. Sin cookie, `pendiente`. */
const dbs = new Map();
let db;
function use(req) {
  const key = /plato=([\w.-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? 'web.pendiente';
  if (!dbs.has(key)) dbs.set(key, scene(key.split('.').pop()));
  db = dbs.get(key);
}

/** Registro de mentira: devuelve una sesión sin firmar con el nombre escrito en el formulario. */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function signUp(body) {
  const exp = Math.floor(Date.now() / 1000) + 864000;
  db.user = {
    id: ME,
    aud: 'authenticated',
    role: 'authenticated',
    email: body.email,
    app_metadata: { provider: 'email' },
    user_metadata: body.data ?? {},
    identities: [{ provider: 'email' }],
    created_at: new Date().toISOString(),
  };
  Object.assign(db.profiles[0], { display_name: body.data?.display_name ?? '' });
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, exp, role: 'authenticated' })}.plato`,
    refresh_token: 'plato',
    token_type: 'bearer',
    expires_in: 864000,
    expires_at: exp,
    user: db.user,
  };
}

const rpc = {
  crear_grupo: (b) => {
    const id = `g${db.groups.length + 1}`;
    const me = member(id, `${id}-yo`, db.profiles[0].display_name, ME, 'owner');
    db.groups.push(group(id, b.p_name, b.p_kind, [me], { requires_approval: b.p_requires_approval ?? false }));
    return id;
  },
  // Finanzas personales inventadas. En la escena «vacio» no hay ninguna.
  mis_finanzas: () => db.personal ?? { entries: [], fixed: [], limits: [], goals: [], aside: [] },
  guardar_apunte: (b) => {
    const row = {
      id: b.p_id ?? `a${db.personal.entries.length + 1}n`,
      kind: b.p_kind,
      concept: b.p_concept,
      amount_cents: b.p_amount_cents,
      currency: b.p_currency,
      category: b.p_category ?? null,
      on_date: b.p_date,
      fixed_id: b.p_fixed ?? null,
      fixed_on: b.p_fixed_on ?? null,
    };
    db.personal.entries = [row, ...db.personal.entries.filter((e) => e.id !== b.p_id)];
    return row.id;
  },
  metas: (b) => (db.goals ?? []).filter((g) => g.group_id === b.p_group),
  guardar_meta: (b) => {
    db.goals ??= [];
    const old = db.goals.find((g) => g.id === b.p_id);
    if (old) return Object.assign(old, { name: b.p_name, target_cents: b.p_amount_cents }).id;
    const id = `m${db.goals.length + 1}n`;
    db.goals.push({
      id,
      group_id: b.p_group,
      name: b.p_name,
      target_cents: b.p_amount_cents,
      saved_cents: 0,
      mine_cents: 0,
    });
    return id;
  },
  apuntar_en_meta: (b) => {
    const g = db.goals.find((x) => x.id === b.p_id);
    g.saved_cents += b.p_amount_cents;
    g.mine_cents += b.p_amount_cents;
    return g.id;
  },
  archivar_meta: (b) => {
    db.goals = db.goals.filter((g) => g.id !== b.p_id);
    return null;
  },
  saldos_grupo: (b) => balances(db, b.p_group),
  generar_recurrentes: () => 0,
  revisar_plazos: () => 0,
  mis_recibos: () => [],
  canal_de_denuncias: () => ({ abierto: false, correo: null }),
  acuerdo_reglas: () => ({
    required: false,
    hash: 'plato',
    items: (db.approval_rules ?? []).map((r) => ({ rule: r.id, missing: [] })),
  }),
  crear_invitacion: (b) => {
    const g = db.groups.find((x) => x.id === b.p_group);
    const inv = {
      id: `inv${db.group_invitations.length}`,
      group_id: b.p_group,
      role: b.p_role,
      expires_at: new Date(Date.now() + b.p_days * 864e5).toISOString(),
      max_uses: b.p_max_uses,
      uses: 0,
      revoked_at: null,
      created_at: new Date().toISOString(),
      needs_approval: b.p_needs_approval ?? g.kind === 'coparentalidad',
    };
    db.group_invitations.push(inv);
    return [{ invitation_id: inv.id, token: 'ejemploPlatoIQgudkid6XdHlZTlNhmv1p0001', ...inv }];
  },
  revocar_invitacion: (b) => {
    db.group_invitations.find((i) => i.id === b.p_invitation).revoked_at = at(22);
    return null;
  },
  ver_invitacion: () => {
    const g = db.invited;
    if (!g) return [];
    return [
      {
        group_id: g.id,
        group_name: g.name,
        group_kind: g.kind,
        currency: g.currency,
        role: 'member',
        invited_by: 'Irene',
        members: g.members.length,
        status: 'valida',
        already_member: db.groups.includes(g),
        unclaimed: [],
        needs_approval: true,
        request_status: db.group_join_requests.find((r) => r.user_id === ME)?.status ?? null,
      },
    ];
  },
  pedir_entrada: () => {
    db.group_join_requests.push({
      id: 'mia',
      group_id: db.invited.id,
      user_id: ME,
      display_name: db.profiles[0].display_name,
      role: 'member',
      status: 'pending',
      created_at: at(22),
    });
    return 'pending';
  },
  decidir_entrada: (b) => {
    const r = db.group_join_requests.find((x) => x.id === b.p_request);
    r.status = b.p_accept ? 'accepted' : 'rejected';
    if (!b.p_accept) return null;
    const g = db.groups.find((x) => x.id === r.group_id) ?? db.invited;
    if (!db.groups.includes(g)) db.groups.push(g);
    const known = g.members.find((m) => m.id === b.p_member);
    if (known) Object.assign(known, { user_id: r.user_id, display_name: r.display_name });
    else g.members.push(member(g.id, `${g.id}-${r.id}`, r.display_name, r.user_id));
    return null;
  },
  decidir_gasto: (b) => {
    const e = db.expenses.find((x) => x.id === b.p_expense);
    const mine = e.approvals.find((a) => a.decision === null);
    if (mine) Object.assign(mine, { decision: b.p_accept ? 'accepted' : 'rejected', reason: b.p_reason ?? null });
    e.status = b.p_accept ? 'accepted' : 'rejected';
    return e.status;
  },
  registrar_liquidacion: (b) => {
    const g = db.groups.find((x) => x.id === b.p_group);
    const id = `n${db.settlements.length}`;
    db.settlements.push(settlement(g, id, b.p_from, b.p_to, b.p_amount_cents, 22));
    return id;
  },
  anular_liquidacion: (b) => {
    db.settlements.find((s) => s.id === b.p_settlement).voided_at = at(22);
    return null;
  },
};

/** Filtros de PostgREST que usa la app: eq, in, is.null. El resto se ignora. */
function select(table, q) {
  let rows = db[table];
  if (table === 'expense_approvals')
    rows = db.expenses.flatMap((e) =>
      e.approvals.map((a) => ({ ...a, expense_id: e.id, group_id: e.group_id, expense: e })),
    );
  if (!rows) return [];
  for (const [k, v] of q) {
    if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3));
    else if (v === 'is.null') rows = rows.filter((r) => r[k] == null);
    else if (v.startsWith('in.')) {
      const set = v
        .slice(4, -1)
        .split(',')
        .map((x) => x.replaceAll('"', ''));
      rows = rows.filter((r) => set.includes(String(r[k])));
    }
  }
  if (table === 'expenses') rows = [...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return rows;
}

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const json = (v, code = 200, headers = {}) => {
    res.writeHead(code, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(v ?? null));
  };
  let raw = '';
  for await (const c of req) raw += c;
  const body = raw && req.headers['content-type']?.includes('json') ? JSON.parse(raw) : {};
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/__olvida/')) {
    dbs.delete(p.slice(10));
    return json({ ok: true });
  }
  use(req);
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = rpc[p.slice(13)];
    return json(fn ? fn(body) : null);
  }
  if (p.startsWith('/rest/v1/')) {
    if (req.method !== 'GET') return json([]);
    const rows = select(p.slice(9), url.searchParams);
    if (req.headers.accept?.includes('pgrst.object')) return json(rows[0]);
    // La app comprueba que ha leído todas las filas (src/lib/readAll.ts): necesita el total.
    const from = Number(url.searchParams.get('offset') ?? 0);
    const page = rows.slice(from, from + Number(url.searchParams.get('limit') ?? 1000));
    const span = page.length ? `${from}-${from + page.length - 1}` : '*';
    return json(page, 200, { 'content-range': `${span}/${rows.length}` });
  }
  if (p.startsWith('/auth/v1/settings')) return json({ external: { email: true } });
  if (p === '/auth/v1/signup') return json(signUp(body));
  if (p === '/auth/v1/user' && db.user) {
    if (req.method === 'PUT') Object.assign(db.user.user_metadata, body.data);
    return json(db.user);
  }
  // Con TIQUE=<foto.jpg>, los tiques se ven; sin ella, la foto falla y queda la fila (también hay que mirarlo).
  if (process.env.TIQUE && p.startsWith('/storage/v1/object/sign/')) {
    if (req.method === 'POST') return json({ signedURL: `${p.replace('/storage/v1', '')}?token=plato` });
    res.writeHead(200, { 'content-type': 'image/jpeg' });
    return createReadStream(process.env.TIQUE).pipe(res);
  }
  if (p.startsWith('/auth/v1/') || p.startsWith('/storage/')) return json({});
  let file = normalize(join(root, p));
  if (!file.startsWith(normalize(root))) return json({}, 403);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
  const type = MIME[extname(file)] ?? 'application/octet-stream';
  // Comprimido, como lo sirve el alojamiento de verdad: si no, medir el arranque engaña.
  const zip = /html|javascript|css|json/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '');
  res.writeHead(200, { 'content-type': type, ...(zip ? { 'content-encoding': 'gzip' } : {}) });
  if (zip) createReadStream(file).pipe(createGzip()).pipe(res);
  else createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Plató en http://localhost:${port}`));
