/** Reparte céntimos en proporción a los pesos. Los que sobran van a los restos mayores, así la suma siempre cuadra. */
export function repartir(centimos, pesos) {
  const suma = pesos.reduce((a, b) => a + b, 0);
  if (!(suma > 0) || pesos.some((p) => !(p >= 0))) return null;
  const exacto = pesos.map((p) => (centimos * p) / suma);
  const partes = exacto.map(Math.floor);
  const orden = exacto.map((x, i) => [x - partes[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  let quedan = centimos - partes.reduce((a, b) => a + b, 0);
  for (const [, i] of orden) if (quedan-- > 0) partes[i] += 1;
  return partes;
}
