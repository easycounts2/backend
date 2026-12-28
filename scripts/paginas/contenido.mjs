/**
 * Textos de las páginas públicas para buscadores. Cada una se dirige a un caso (docs/REGLAS_PRODUCTO.md, 18).
 * `reparto`: el ejemplo de la calculadora. `modo` dice qué mide cada peso. Importes inventados.
 * Lo que se dice de otras apps lleva la fecha en que se comprobó. No se promete validez legal.
 */
const SALDO = 'Un gasto no entra en el saldo hasta que lo aceptan las personas implicadas.';

export const PAGINAS = [
  {
    ruta: 'para/pareja',
    menu: 'Parejas',
    titulo: 'Gastos en pareja: repartirlos según lo que gana cada uno',
    descripcion:
      'Calcula cuánto pone cada uno a partes iguales o en proporción al sueldo. Y lleva las cuentas de casa sin una hoja de cálculo.',
    h1: 'La casa a medias, aunque no ganéis lo mismo',
    entrada: 'A partes iguales no siempre es lo justo. Pon vuestros sueldos y mira cuánto le toca a cada uno.',
    reparto: {
      gasto: 'Alquiler y facturas del mes',
      total: 900,
      modo: 'Sueldo al mes',
      unidad: '€',
      partes: [
        ['Tú', 1800],
        ['Tu pareja', 1200],
      ],
    },
    bloques: [
      [
        'La cuenta, paso a paso',
        [
          'Suma los dos sueldos: 1.800 € más 1.200 € son 3.000 €. Divide cada sueldo entre esa suma: salen un 60 % y un 40 %.',
          'Aplica esos porcentajes al gasto. De 900 €, uno pone 540 € y el otro 360 €. A los dos les cuesta la misma parte de lo que ganan.',
        ],
      ],
      [
        'Cuándo conviene cada reparto',
        [
          'A partes iguales va bien si ganáis parecido o si queréis no pensarlo. En proporción encaja cuando hay mucha diferencia de sueldo.',
          'También podéis mezclar: el alquiler en proporción y las cenas a medias. En easycounts cada gasto lleva su reparto.',
        ],
      ],
      [
        'Sin perseguir a nadie',
        [
          `Uno apunta, el otro lo ve y dice si está bien. ${SALDO} Lo que no compartes no lo ve nadie.`,
          'La otra persona entra con un enlace y su nombre. No tiene que crear una cuenta para empezar.',
        ],
      ],
    ],
    ver: ['guias/repartir-gastos-segun-sueldo', 'guias/alternativa-a-splitwise'],
  },
  {
    ruta: 'para/piso',
    menu: 'Pisos',
    titulo: 'Gastos de piso compartido: alquiler, luz y compra sin líos',
    descripcion:
      'Reparte el alquiler según el tamaño de cada habitación y lleva la luz, el wifi y la compra del piso en un solo sitio.',
    h1: 'El piso, repartido por habitaciones',
    entrada: 'La grande no puede costar igual que la que da al patio. Pon los metros de cada una.',
    reparto: {
      gasto: 'Alquiler del mes',
      total: 1200,
      modo: 'Metros de la habitación',
      unidad: 'm²',
      partes: [
        ['Habitación grande', 16],
        ['Habitación mediana', 12],
        ['Habitación pequeña', 9],
      ],
    },
    bloques: [
      [
        'Qué se reparte y cómo',
        [
          'El alquiler suele ir por habitación. La luz, el agua y el wifi, a partes iguales. La compra, solo entre quienes la comen.',
          'Poneos de acuerdo una vez y dejadlo apuntado. Las discusiones empiezan cuando cada uno recuerda una cosa distinta.',
        ],
      ],
      [
        'Cuando alguien se va o llega',
        [
          'Cerrad las cuentas el día del cambio y empezad desde ahí. Si alguien se queda sin pagar una factura que llega después, apuntadla con la fecha del consumo.',
          'Quien entra nuevo recibe el enlace del grupo y participa con su nombre, sin crear una cuenta.',
        ],
      ],
      [
        'Un solo pago en vez de siete',
        [
          `easycounts suma todo y os dice quién paga a quién para quedar a cero. ${SALDO} Los pagos los hacéis vosotros: por Bizum, transferencia o en mano.`,
        ],
      ],
    ],
    ver: ['guias/repartir-alquiler-por-habitaciones', 'guias/alternativa-a-splitwise'],
  },
  {
    ruta: 'para/coparentalidad',
    menu: 'Familias separadas',
    titulo: 'Gastos de los hijos entre padres separados, apuntados y aceptados',
    descripcion:
      'Los gastos de los hijos en un registro que veis los dos, con lo que ha aceptado cada uno y un informe que se puede comprobar.',
    h1: 'Los gastos de los hijos, en un sitio que veis los dos',
    entrada: 'Pon el gasto y el porcentaje que os toca. Manda siempre lo que diga vuestro convenio o sentencia.',
    reparto: {
      gasto: 'Dentista',
      total: 180,
      modo: 'Porcentaje acordado',
      unidad: '%',
      partes: [
        ['Una parte', 60],
        ['La otra parte', 40],
      ],
    },
    bloques: [
      [
        'Antes de gastar, preguntar',
        [
          'Uno propone el gasto con su importe y el otro contesta en la app. La respuesta queda guardada con su fecha, y no hay que buscarla en una conversación de hace meses.',
          `Si no hay acuerdo, se explica el motivo. ${SALDO}`,
        ],
      ],
      [
        'Un informe que se puede comprobar',
        [
          'Reúne gastos, respuestas, pagos y también lo borrado. Lleva una huella: si alguien cambia el archivo de datos, deja de coincidir.',
          'Podéis dar acceso temporal de solo lectura a una persona mediadora, si los dos estáis de acuerdo. No es asesoramiento legal, y su valor en un procedimiento lo decide quien lo lleve.',
        ],
      ],
      [
        'Si hablar con la otra persona no es seguro',
        [
          'La app se puede usar sin mensajes entre vosotros. Si tienes miedo, llama al 016, gratis y a cualquier hora. En una emergencia, al 112.',
        ],
      ],
    ],
    ver: ['guias/gastos-ordinarios-y-extraordinarios'],
  },
  {
    ruta: 'guias/repartir-gastos-segun-sueldo',
    titulo: 'Cómo repartir los gastos según el sueldo, con calculadora',
    descripcion:
      'La fórmula para dividir los gastos de casa en proporción a lo que gana cada uno, con un ejemplo y una calculadora.',
    h1: 'Repartir según el sueldo',
    entrada: 'Tu parte es tu sueldo dividido entre la suma de los sueldos. Cámbialos y verás el resultado.',
    reparto: {
      gasto: 'Gastos comunes del mes',
      total: 1450,
      modo: 'Sueldo neto al mes',
      unidad: '€',
      partes: [
        ['Persona A', 2100],
        ['Persona B', 1400],
      ],
    },
    bloques: [
      [
        'Qué sueldo usar',
        [
          'El neto, lo que llega a la cuenta. Si tienes catorce pagas, súmalas y divide entre doce. Si tus ingresos cambian, usa la media de los últimos seis meses y revísala cada cierto tiempo.',
        ],
      ],
      [
        'Qué gastos meter',
        [
          'Los que existen porque vivís juntos: alquiler o hipoteca, suministros, comida y limpieza. El gimnasio de uno o el regalo a su hermana, fuera.',
          'Decidid antes qué pasa con los gastos grandes, como un sofá. Lo que se compra a medias también se reparte si algún día cada uno sigue por su lado.',
        ],
      ],
      [
        'Los céntimos',
        [
          'Al aplicar porcentajes casi nunca sale redondo. La calculadora reparte los céntimos sueltos para que la suma dé el total exacto. easycounts hace lo mismo en cada gasto.',
        ],
      ],
    ],
    ver: ['para/pareja'],
  },
  {
    ruta: 'guias/repartir-alquiler-por-habitaciones',
    titulo: 'Repartir el alquiler por habitaciones: calculadora por metros',
    descripcion:
      'Cómo dividir el alquiler cuando las habitaciones no son iguales: por metros, con las zonas comunes aparte.',
    h1: 'Cada habitación, su precio',
    entrada: 'Escribe los metros de cada habitación. El alquiler se reparte en la misma proporción.',
    reparto: {
      gasto: 'Alquiler',
      total: 1500,
      modo: 'Metros de la habitación',
      unidad: 'm²',
      partes: [
        ['Habitación 1', 18],
        ['Habitación 2', 14],
        ['Habitación 3', 11],
        ['Habitación 4', 9],
      ],
    },
    bloques: [
      [
        'Por qué a veces solo con los metros no basta',
        [
          'La cocina, el salón y el baño los usáis todos por igual. Repartir todo por metros carga demasiado a la habitación grande.',
          'Una salida sencilla: la mitad del alquiler a partes iguales, por las zonas comunes, y la otra mitad por metros.',
        ],
      ],
      [
        'Lo que no miden los metros',
        [
          'Un baño propio, un balcón o una ventana a la calle también valen algo. Poned una cantidad fija al mes por cada extra y restadla del alquiler antes de repartir el resto.',
        ],
      ],
      [
        'Una forma de saber si es justo',
        [
          'Preguntad si alguien cambiaría su habitación por otra al precio que ha salido. Si todos dicen que no, el reparto está bien.',
        ],
      ],
    ],
    ver: ['para/piso'],
  },
  {
    ruta: 'guias/gastos-ordinarios-y-extraordinarios',
    titulo: 'Gastos ordinarios y extraordinarios de los hijos: diferencias',
    descripcion:
      'Qué suele considerarse gasto ordinario y extraordinario de los hijos tras una separación, y cómo dejar constancia de lo acordado.',
    h1: 'Ordinario o extraordinario',
    entrada: 'La diferencia importa porque lo ordinario suele ir en la pensión y lo extraordinario se paga aparte.',
    reparto: {
      gasto: 'Gafas',
      total: 240,
      modo: 'Porcentaje acordado',
      unidad: '%',
      partes: [
        ['Una parte', 50],
        ['La otra parte', 50],
      ],
    },
    bloques: [
      [
        'Ordinarios: los que se pueden prever',
        [
          'Se repiten y se sabe que van a llegar: comida, ropa, casa, material escolar. Lo habitual es que estén cubiertos por la pensión o por el reparto que fija el convenio.',
        ],
      ],
      [
        'Extraordinarios: los que no',
        [
          'Son necesarios pero imprevisibles, como un tratamiento dental o unas gafas que no cubre la sanidad pública. Otros son voluntarios, como una actividad que no hacía antes, y suelen pedir el acuerdo de los dos.',
          'Cada convenio y cada juzgado lo concreta a su manera. Lee primero el vuestro y, si no está claro, pregunta a un profesional.',
        ],
      ],
      [
        'Qué conviene guardar',
        [
          'Quién lo propuso, cuánto costaba, qué contestó la otra persona y el recibo. Pide el acuerdo antes de pagar, salvo que sea urgente.',
          'Esta guía es información general, no asesoramiento legal.',
        ],
      ],
    ],
    ver: ['para/coparentalidad'],
  },
  {
    ruta: 'guias/alternativa-a-splitwise',
    titulo: 'Alternativa a Splitwise en español, sin tope de gastos',
    descripcion:
      'Trae tus gastos de Splitwise o Tricount con un archivo y sigue apuntando sin límite diario. Qué se importa y qué no.',
    h1: 'Cambiar de app sin empezar de cero',
    entrada: 'Descarga tus gastos de Splitwise, súbelos a un grupo de easycounts y sigue donde estabas.',
    reparto: {
      gasto: 'Cena del viaje',
      total: 84.2,
      modo: 'Partes',
      unidad: '',
      partes: [
        ['Ana', 1],
        ['Bruno', 1],
        ['Carla', 1],
      ],
    },
    bloques: [
      [
        'Cómo se hace',
        [
          'Entra en la web de Splitwise, abre el grupo y expórtalo como hoja de cálculo. Te descargas un archivo CSV.',
          'En easycounts, crea el grupo, entra en «Importar gastos» y elige el archivo. Si los nombres no coinciden, la app te pregunta quién es quién.',
        ],
      ],
      [
        'Qué viene y qué no',
        [
          'Vienen la fecha, el concepto, el importe, quién pagó y el reparto de cada gasto. No vienen los pagos entre personas, las devoluciones ni los gastos en otra moneda: esos los avisa y se apuntan a mano.',
          `Los gastos importados esperan a que los acepte el resto. ${SALDO}`,
        ],
      ],
      [
        'En qué se diferencia',
        [
          'En easycounts puedes apuntar todos los gastos que quieras al día, gratis y sin anuncios. La versión gratis de Splitwise pone un tope diario, según sus propios usuarios y los análisis publicados que consultamos el 28 de diciembre de 2026.',
          'La otra diferencia es la aceptación: aquí nadie te carga un gasto sin que digas que sí.',
        ],
      ],
    ],
    ver: ['para/piso', 'para/pareja'],
  },
];
