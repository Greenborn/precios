// Exporta datos tabulares de un grafico como CSV: separador coma, UTF-8 con BOM (para Excel),
// decimales con punto (los valores llegan ya formateados) y escape de comillas, comas y saltos de linea.

const BOM = '\uFEFF'

function escaparCelda(valor) {
  if (valor === null || valor === undefined) return ''
  const texto = String(valor)
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

// tabla: { encabezados: string[], filas: Array<Array<string|number>> }
export function generarCsv({ encabezados, filas }) {
  const lineas = [encabezados, ...filas].map(fila => fila.map(escaparCelda).join(','))
  return BOM + lineas.join('\r\n') + '\r\n'
}

export function descargarCsv(tabla, nombreArchivo = 'datos') {
  const blob = new Blob([generarCsv(tabla)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreArchivo}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
