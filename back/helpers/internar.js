// Pool de cadenas repetidas de las caches en memoria: el driver crea un string nuevo por
// fila, así que un mismo nombre o id queda copiado cientos de veces. Se vacía en cada
// regeneración de diccionarios para no retener valores que ya no existen.
const pool = new Map()

function internar(valor) {
  if (typeof valor !== 'string') return valor
  const existente = pool.get(valor)
  if (existente !== undefined) return existente
  pool.set(valor, valor)
  return valor
}

function reiniciar() {
  pool.clear()
}

module.exports = { internar, reiniciar }
