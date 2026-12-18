// Nombres de periodo para la evolucion de precios (periodos "YYYY-MM").
// Convencion: la barra/variacion de un mes M compara el precio promedio de M-1 con el de M,
// y su intervalo es "del 1 de (M-1) al 1 de M" (el 1 de M no se incluye en el mes M-1).

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function partes(periodo) {
  const [a, m] = periodo.split('-').map(Number)
  return { a, m }
}

export function periodoAnterior(periodo) {
  const { a, m } = partes(periodo)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

// "noviembre de 2026"
export function nombrePeriodo(periodo) {
  const { a, m } = partes(periodo)
  return `${MESES[m - 1]} de ${a}`
}

// Intervalo de la variacion del mes M: { desde: '1 de noviembre de 2026', hasta: '1 de diciembre de 2026', texto }
export function intervaloIntermensual(periodo) {
  const desde = `1 de ${nombrePeriodo(periodoAnterior(periodo))}`
  const hasta = `1 de ${nombrePeriodo(periodo)}`
  return { desde, hasta, texto: `del ${desde} al ${hasta}` }
}
