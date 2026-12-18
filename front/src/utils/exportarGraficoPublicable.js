// Exporta un grafico como imagen cuadrada PNG (1980x1980) lista para publicar:
// titulo, grafico y pie de pagina con la metodologia.
// El grafico se vuelve a dibujar en una resolucion mayor (no se escala el canvas
// de pantalla) para que el resultado no quede pixelado.
import { applyChartDefaults, themeData } from '@/utils/chartTheme'

export const EXPORT_SIZE = 1980
const MARGIN = 60
const CHART_W = EXPORT_SIZE - MARGIN * 2
const CHART_H = 1240
const DPR = 2
const FONT_FAMILY = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const EXPORT_FONT_SIZE = 24 // el grafico de pantalla usa 12px; aca se escala para la imagen final

let chartJsPromise = null
function loadChartJS() {
  if (!chartJsPromise) {
    chartJsPromise = import('chart.js/auto').then(m => {
      applyChartDefaults(m.Chart)
      return m.Chart
    })
  }
  return chartJsPromise
}

// Parte un texto en lineas que entren en maxWidth con el contexto y la fuente ya configurados
function envolver(ctx, texto, maxWidth) {
  const lineas = []
  for (const parrafo of String(texto).split('\n')) {
    const palabras = parrafo.split(/\s+/).filter(Boolean)
    let linea = ''
    for (const palabra of palabras) {
      const prueba = linea ? `${linea} ${palabra}` : palabra
      if (ctx.measureText(prueba).width > maxWidth && linea) {
        lineas.push(linea)
        linea = palabra
      } else {
        linea = prueba
      }
    }
    lineas.push(linea)
  }
  return lineas
}

function dibujarGrafico(Chart, { type, data, options }) {
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:${CHART_W}px;height:${CHART_H}px;`
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  document.body.appendChild(host)

  const defaults = Chart.defaults.font
  const tamanioOriginal = defaults.size
  defaults.size = EXPORT_FONT_SIZE
  let chart = null
  try {
    chart = new Chart(canvas, {
      type,
      data: themeData(type, data),
      options: {
        ...options,
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: DPR,
      },
    })
    // Copia del canvas a resolucion alta, antes de destruir el grafico
    const copia = document.createElement('canvas')
    copia.width = canvas.width
    copia.height = canvas.height
    copia.getContext('2d').drawImage(canvas, 0, 0)
    return copia
  } finally {
    if (chart) chart.destroy()
    host.remove()
    defaults.size = tamanioOriginal
  }
}

export async function exportarGraficoPublicable({ titulo, subtitulo = '', metodologia, type, data, options = {}, nombreArchivo = 'grafico' }) {
  const Chart = await loadChartJS()
  const grafico = dibujarGrafico(Chart, { type, data, options })

  const canvas = document.createElement('canvas')
  canvas.width = EXPORT_SIZE
  canvas.height = EXPORT_SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE)
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  // Titulo y subtitulo
  let y = MARGIN
  ctx.fillStyle = '#0f172a'
  ctx.font = `700 60px ${FONT_FAMILY}`
  ctx.fillText(titulo, MARGIN, y, CHART_W)
  y += 76
  if (subtitulo) {
    ctx.fillStyle = '#475569'
    ctx.font = `400 34px ${FONT_FAMILY}`
    ctx.fillText(subtitulo, MARGIN, y, CHART_W)
    y += 52
  }

  // Grafico
  const chartY = y + 24
  ctx.drawImage(grafico, MARGIN, chartY, CHART_W, CHART_H)

  // Pie de pagina con la metodologia
  const pieY = chartY + CHART_H + 30
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(MARGIN, pieY)
  ctx.lineTo(EXPORT_SIZE - MARGIN, pieY)
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = `400 26px ${FONT_FAMILY}`
  const lineas = envolver(ctx, metodologia, CHART_W)
  const lineaH = 36
  const maxLineas = Math.floor((EXPORT_SIZE - MARGIN - (pieY + 24)) / lineaH)
  lineas.slice(0, maxLineas).forEach((l, i) => ctx.fillText(l, MARGIN, pieY + 24 + i * lineaH, CHART_W))

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreArchivo}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
