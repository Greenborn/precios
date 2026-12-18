// Evolucion diaria de precios de la barra "Variacion intermensual" de un periodo M.
// Convencion: la barra M es la variacion entre el mes M-1 y el M, es decir, el intervalo
// "del 1 de (M-1) al 1 de M". El detalle diario recorre ese intervalo completo: los dias
// del mes M-1 y el 1 de M (inclusive).
// Calculo bajo demanda (no se persiste): para cada dia, precio promedio por producto
// (todos los locales) y, para los productos presentes en el dia y en el dia anterior, la
// MEDIA GEOMETRICA de p1/p0 acotada a [RATIO_MIN, RATIO_MAX]. Mismo criterio que la variacion
// mensual del indice en helpers/evolucion_precios.js, pero con paso diario.
const RATIO_MIN = 0.5
const RATIO_MAX = 2

const PERIODO_RE = /^\d{4}-(0[1-9]|1[0-2])$/

function dias_del_mes(periodo) {
  const [a, m] = periodo.split('-').map(Number)
  const n = new Date(Date.UTC(a, m, 0)).getUTCDate()
  return Array.from({ length: n }, (_, i) => `${periodo}-${String(i + 1).padStart(2, '0')}`)
}

// Dia anterior / siguiente en formato YYYY-MM-DD (aritmetica en UTC, sin efectos de zona horaria)
function dia_anterior(dia) {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10)
}
function dia_siguiente(dia) {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10)
}

function mes_anterior(periodo) {
  const [a, m] = periodo.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

// Dias del intervalo de la barra M: 1 de M-1 ... 1 de M (inclusive)
function dias_intervalo(periodo) {
  const dias = dias_del_mes(mes_anterior(periodo))
  return [...dias, `${periodo}-01`]
}

// filas: [{ dia: 'YYYY-MM-DD', product_id, p (promedio), n (registros) }], incluye el dia previo al primero del intervalo
// Devuelve { dias: [{ dia, variacion_pct, productos_comparados, productos_dia, registros, valido }] }
function variaciones_diarias(filas, periodo) {
  const por_dia = new Map()
  const registros = new Map()
  for (const f of filas) {
    if (!por_dia.has(f.dia)) { por_dia.set(f.dia, new Map()); registros.set(f.dia, 0) }
    por_dia.get(f.dia).set(f.product_id, Number(f.p))
    registros.set(f.dia, registros.get(f.dia) + Number(f.n))
  }
  const dias = dias_intervalo(periodo).map((dia) => {
    const actual = por_dia.get(dia) || new Map()
    const anterior = por_dia.get(dia_anterior(dia))
    let comparados = 0
    let variacion = 0
    if (anterior && actual.size) {
      let suma_log = 0
      for (const [id, p1] of actual) {
        const p0 = anterior.get(id)
        if (!p0) continue
        suma_log += Math.log(Math.min(RATIO_MAX, Math.max(RATIO_MIN, p1 / p0)))
        comparados++
      }
      if (comparados) variacion = (Math.exp(suma_log / comparados) - 1) * 100
    }
    return {
      dia,
      variacion_pct: variacion,
      productos_comparados: comparados,
      productos_dia: actual.size,
      registros: registros.get(dia) || 0,
      valido: comparados > 0,
    }
  })
  return { periodo, dias }
}

// Consulta la base (solo lectura) y calcula el detalle diario del mes
async function calcular(periodo) {
  if (!PERIODO_RE.test(periodo || '')) throw new Error('Periodo inválido (formato YYYY-MM).')
  // Intervalo [1 de M-1, 1 de M]; desde el dia previo al primero, para tener la referencia del primer dia
  const [primero] = dias_intervalo(periodo)
  const desde = `${dia_anterior(primero)} 00:00:00`
  const hasta = `${dia_siguiente(`${periodo}-01`)} 00:00:00`
  const filas = await global.knex('price')
    .select(global.knex.raw(`DATE_FORMAT(date_time, '%Y-%m-%d') AS dia`), 'product_id')
    .avg({ p: 'price' })
    .count({ n: '*' })
    .where('date_time', '>=', desde)
    .where('date_time', '<', hasta)
    .where('price', '>', 0)
    .groupBy('dia', 'product_id')
  return variaciones_diarias(filas, periodo)
}

module.exports = { calcular, variaciones_diarias, dias_intervalo, dia_anterior, PERIODO_RE }
