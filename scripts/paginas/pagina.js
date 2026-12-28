/* Calculadora de las páginas públicas. Se incrusta en cada una (scripts/paginas/generar.mjs). */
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
})();
