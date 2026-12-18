// Exporta un grafico como imagen cuadrada PNG (1980x1980) lista para publicar:
// titulo, grafico y pie de pagina con la metodologia.
// El grafico se vuelve a dibujar en una resolucion mayor (no se escala el canvas
// de pantalla) para que el resultado no quede pixelado.
import { applyChartDefaults, themeData } from '@/utils/chartTheme'

export const EXPORT_SIZE = 1980
const MARGIN = 60
const CHART_W = EXPORT_SIZE - MARGIN * 2
const CHART_H_MAX = 1240
const DPR = 2
const FONT_FAMILY = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

// Tamanios de letra (px en la imagen final). "grafico" escala la fuente interna de Chart.js.
export const TAMANIOS_DEFAULT = Object.freeze({ titulo: 60, subtitulo: 34, pie: 26, grafico: 24 })
export const TAMANIOS_LIMITES = Object.freeze({
  titulo: [36, 90],
  subtitulo: [20, 50],
  pie: [16, 40],
  grafico: [12, 40],
})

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

function normalizarTamanios(tamanios = {}) {
  const out = { ...TAMANIOS_DEFAULT }
  for (const k of Object.keys(out)) {
    const v = Number(tamanios[k])
    if (Number.isFinite(v) && v > 0) {
      const [min, max] = TAMANIOS_LIMITES[k]
      out[k] = Math.min(max, Math.max(min, v))
    }
  }
  return out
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

// Envuelve y limita a maxLineas; si sobra texto, la ultima linea se corta con "…"
function ajustarLineas(ctx, texto, maxWidth, maxLineas) {
  const lineas = envolver(ctx, texto, maxWidth)
  if (lineas.length <= maxLineas) return lineas
  const cortadas = lineas.slice(0, maxLineas)
  let ultima = cortadas[maxLineas - 1]
  while (ultima.length > 1 && ctx.measureText(`${ultima}…`).width > maxWidth) {
    ultima = ultima.slice(0, -1).trimEnd()
  }
  cortadas[maxLineas - 1] = `${ultima}…`
  return cortadas
}

function dibujarGrafico(Chart, { type, data, options, fuente, alto }) {
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:${CHART_W}px;height:${alto}px;`
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  document.body.appendChild(host)

  const defaults = Chart.defaults.font
  const tamanioOriginal = defaults.size
  defaults.size = fuente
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

// Devuelve { canvas, pie } con el canvas final 1980x1980 (sin descargarlo).
// pie.truncado indica si el texto de metodologia no entro completo en el pie.
export async function renderizarGraficoPublicable({ titulo, subtitulo = '', metodologia, type, data, options = {}, tamanios }) {
  const Chart = await loadChartJS()
  const t = normalizarTamanios(tamanios)

  const canvas = document.createElement('canvas')
  canvas.width = EXPORT_SIZE
  canvas.height = EXPORT_SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE)
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  // Titulo (hasta 2 lineas) y subtitulo (1 linea)
  let y = MARGIN
  ctx.fillStyle = '#0f172a'
  ctx.font = `700 ${t.titulo}px ${FONT_FAMILY}`
  const lineasTitulo = ajustarLineas(ctx, titulo, CHART_W, 2)
  const lhTitulo = Math.round(t.titulo * 1.25)
  lineasTitulo.forEach((l, i) => ctx.fillText(l, MARGIN, y + i * lhTitulo, CHART_W))
  y += lineasTitulo.length * lhTitulo + 16

  if (subtitulo) {
    ctx.fillStyle = '#475569'
    ctx.font = `400 ${t.subtitulo}px ${FONT_FAMILY}`
    const lineasSub = ajustarLineas(ctx, subtitulo, CHART_W, 2)
    const lhSub = Math.round(t.subtitulo * 1.35)
    lineasSub.forEach((l, i) => ctx.fillText(l, MARGIN, y + i * lhSub, CHART_W))
    y += lineasSub.length * lhSub + 12
  }

  // Pie de pagina: se calcula primero para saber cuanto espacio deja al grafico
  ctx.font = `400 ${t.pie}px ${FONT_FAMILY}`
  const lineaPie = Math.round(t.pie * 1.4)
  const PIE_PAD = 24
  const pieLineas = ajustarLineas(ctx, metodologia, CHART_W, 6)
  const pieAlto = PIE_PAD + pieLineas.length * lineaPie

  const chartY = y + 24
  const chartH = Math.max(300, Math.min(CHART_H_MAX, EXPORT_SIZE - MARGIN - pieAlto - 30 - chartY))

  const grafico = dibujarGrafico(Chart, { type, data, options, fuente: t.grafico, alto: chartH })
  ctx.drawImage(grafico, MARGIN, chartY, CHART_W, chartH)

  const pieY = chartY + chartH + 30
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(MARGIN, pieY)
  ctx.lineTo(EXPORT_SIZE - MARGIN, pieY)
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = `400 ${t.pie}px ${FONT_FAMILY}`
  const maxLineasPie = Math.max(1, Math.floor((EXPORT_SIZE - MARGIN - (pieY + PIE_PAD)) / lineaPie))
  const lineasFinales = pieLineas.length > maxLineasPie
    ? ajustarLineas(ctx, metodologia, CHART_W, maxLineasPie)
    : pieLineas
  lineasFinales.forEach((l, i) => ctx.fillText(l, MARGIN, pieY + PIE_PAD + i * lineaPie, CHART_W))

  // Lineas totales sin limite (el limite de 6 de ajustarLineas tambien cuenta como truncado)
  const lineasTotales = envolver(ctx, metodologia, CHART_W).length
  const pie = {
    lineasTotales,
    lineasMostradas: lineasFinales.length,
    truncado: lineasTotales > lineasFinales.length,
  }

  return { canvas, pie }
}

export function canvasABlob(canvas) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}

export function descargarBlob(blob, nombreArchivo = 'grafico') {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreArchivo}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportarGraficoPublicable({ nombreArchivo = 'grafico', ...params }) {
  const { canvas } = await renderizarGraficoPublicable(params)
  const blob = await canvasABlob(canvas)
  descargarBlob(blob, nombreArchivo)
}
