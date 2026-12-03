// Consentimiento de cookies (RGPD / directiva ePrivacy).
// Google Analytics es lo único no esencial: no se carga hasta que el usuario acepta.
import { ref } from 'vue'

const CLAVE = 'precios.consentimiento_cookies'
const GA_ID = 'G-E6C2XNBM9N'
const VALIDEZ_MS = 1000 * 60 * 60 * 24 * 180 // pasados 6 meses se vuelve a preguntar

function leer() {
  try {
    const { valor, fecha } = JSON.parse(localStorage.getItem(CLAVE))
    const vigente = Date.now() - fecha < VALIDEZ_MS
    return vigente && (valor === 'aceptado' || valor === 'rechazado') ? valor : null
  } catch (e) {
    return null
  }
}

// null = todavía no eligió
export const consentimiento = ref(leer())
export const avisoVisible = ref(consentimiento.value === null)

let analyticsCargado = false

function cargarAnalytics() {
  if (analyticsCargado) return
  analyticsCargado = true
  window.dataLayer = window.dataLayer || []
  window.gtag = function () { window.dataLayer.push(arguments) }
  window.gtag('js', new Date())
  window.gtag('config', GA_ID)
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
  document.head.appendChild(script)
}

// Borra las cookies _ga* (también las que hayan quedado de antes del aviso).
function borrarCookiesAnalytics() {
  const partes = window.location.hostname.split('.')
  const dominios = ['', ...partes.map((_, i) => '; domain=.' + partes.slice(i).join('.'))]
  document.cookie.split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((nombre) => nombre === '_ga' || nombre.startsWith('_ga_') || nombre === '_gid')
    .forEach((nombre) => dominios.forEach((dominio) => {
      document.cookie = `${nombre}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${dominio}`
    }))
}

export function iniciarConsentimiento() {
  if (consentimiento.value === 'aceptado') cargarAnalytics()
  else borrarCookiesAnalytics()
}

export function elegirConsentimiento(valor) {
  consentimiento.value = valor
  avisoVisible.value = false
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ valor, fecha: Date.now() }))
  } catch (e) { /* sin storage: la elección dura sólo esta sesión */ }

  if (valor === 'aceptado') return cargarAnalytics()
  // gtag ya en memoria volvería a crear las cookies: se desactiva y se recarga.
  window[`ga-disable-${GA_ID}`] = true
  borrarCookiesAnalytics()
  if (analyticsCargado) window.location.reload()
}
