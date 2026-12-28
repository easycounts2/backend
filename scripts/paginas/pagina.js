/* Calculadora y lista de espera de las páginas públicas. Se incrusta en cada una (scripts/paginas/generar.mjs). */
(function () {
  var dinero = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  function numero(v) {
    v = String(v).trim().replace(/\s/g, '');
    if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
  }
  var calc = document.querySelector('[data-calculadora]');
  if (calc) {
    var total = calc.querySelector('[data-total]');
    var pesos = [].slice.call(calc.querySelectorAll('[data-peso]'));
    var barras = [].slice.call(calc.querySelectorAll('[data-barra]'));
    var aviso = calc.querySelector('[data-aviso]');
    var pinta = function () {
      var t = numero(total.value);
      var p = pesos.map(function (x) {
        return numero(x.value);
      });
      var partes = t >= 0 && t <= 1e7 ? repartir(Math.round(t * 100), p) : null;
      aviso.textContent = partes ? '' : 'Escribe números, y que al menos una parte sea mayor que cero.';
      if (!partes) return;
      var mayor = Math.max.apply(null, partes) || 1;
      barras.forEach(function (b, i) {
        b.style.setProperty('--largo', partes[i] / mayor);
        b.querySelector('[data-importe]').textContent = dinero.format(partes[i] / 100);
      });
    };
    calc.addEventListener('input', pinta);
  }

  var lista = document.querySelector('[data-lista]');
  if (!lista) return;
  var api = lista.getAttribute('data-api');
  var clave = lista.getAttribute('data-clave');
  function rpc(fn, args) {
    return fetch(api + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: clave, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
    }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.status === 204 ? null : r.json();
    });
  }
  // Solo se enseña si la lista está abierta: un formulario que no guarda nada sería peor que ninguno.
  rpc('lista_lanzamiento_abierta').then(
    function (abierta) {
      lista.hidden = abierta !== true;
    },
    function () {},
  );
  var estado = lista.querySelector('[data-estado]');
  var correo = lista.querySelector('[name=correo]');
  var TEXTO = {
    bien: 'Apuntado. Te escribiremos una vez, cuando salga.',
    cerrada: 'La lista está cerrada ahora mismo.',
    demasiadas: 'Demasiados intentos seguidos. Prueba dentro de una hora.',
    correo: 'Ese correo no parece completo. Revísalo.',
  };
  function enviar(fn, args, hecho) {
    estado.textContent = 'Enviando…';
    rpc(fn, args).then(
      function (r) {
        estado.textContent = hecho || TEXTO[r] || TEXTO.cerrada;
      },
      function () {
        estado.textContent = 'No ha llegado. Comprueba tu conexión y vuelve a probar.';
      },
    );
  }
  lista.querySelector('form').addEventListener('submit', function (e) {
    e.preventDefault();
    enviar('apuntarme_lanzamiento', {
      p_label: correo.value,
      p_category: lista.getAttribute('data-caso'),
      p_on: lista.querySelector('[name=reserva]').checked,
    });
  });
  lista.querySelector('[data-quitar]').addEventListener('click', function () {
    if (!correo.value) {
      estado.textContent = 'Escribe arriba el correo que quieres quitar.';
      return correo.focus();
    }
    enviar('salir_lanzamiento', { p_label: correo.value }, 'Hecho. Si ese correo estaba, ya no está.');
  });
})();
