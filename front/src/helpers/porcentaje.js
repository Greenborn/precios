// Porcentajes de negocio: formato es-AR con signo explícito y dos decimales ("+3,25 %", "-1,40 %").
// Norma en agents.md ("Norma para porcentajes"). El back envía números crudos; el formato es de front.

// Convierte a número. Acepta number o string con coma/punto decimal. Devuelve NaN si no es numérico.
function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return NaN
  if (typeof valor === 'string') return Number(valor.trim().replace(',', '.'))
  return Number(valor)
}

// "+3,25 %" / "-1,40 %" / "0,00 %". Vacío si el valor no es numérico.
// signDisplay 'exceptZero': sin signo en cero (neutro).
export function formatPorcentaje(valor, decimales = 2) {
  const n = aNumero(valor)
  if (!Number.isFinite(n)) return ''
  const fmt = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
    signDisplay: 'exceptZero',
  })
  return fmt.format(n) + ' %'
}

// Clase de color según el signo: gb-pct--pos (verde), gb-pct--neg (rojo), gb-pct--zero (neutro).
// '' si el valor no es numérico.
export function claseSignoPorcentaje(valor) {
  const n = aNumero(valor)
  if (!Number.isFinite(n)) return ''
  if (n > 0) return 'gb-pct--pos'
  if (n < 0) return 'gb-pct--neg'
  return 'gb-pct--zero'
}
