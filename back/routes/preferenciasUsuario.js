// Preferencias del usuario logueado (almacen sso.preferencias, tabla gb_sso_preferencias).
// Solo sesion valida: el usuario sale de req.user (token validado por sso.authMiddleware)
// en middleware/Admin.js). Nunca se acepta un user_id desde el body, query ni params.
const express = require('express')
const sso = require('../sso')

const router = express.Router()
module.exports = router

const ok = (res, data) => res.status(200).send({ stat: true, data })
const err = (res, text) => res.status(200).send({ stat: false, text })

// Claves permitidas y su validador de valor
const TAMANIOS_LIMITES = { titulo: [36, 90], subtitulo: [20, 50], pie: [16, 40], grafico: [12, 40] }

function entero_en_rango(v, [min, max]) {
  return Number.isInteger(v) && v >= min && v <= max
}

const CLAVES = {
  exportacion_grafico: (valor) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false
    const claves = Object.keys(TAMANIOS_LIMITES)
    if (Object.keys(valor).some((k) => !claves.includes(k))) return false
    return claves.every((k) => entero_en_rango(valor[k], TAMANIOS_LIMITES[k]))
  },
}

function usuario_id(req) {
  return req.user?.id
}

function clave_valida(req, res) {
  const clave = req.params.clave
  if (!Object.prototype.hasOwnProperty.call(CLAVES, clave)) {
    err(res, 'Preferencia no permitida')
    return null
  }
  return clave
}

// GET /:clave - valor de la preferencia del usuario (null si no tiene)
router.get('/:clave', async (req, res) => {
  try {
    const clave = clave_valida(req, res)
    if (!clave) return
    const valor = await sso.preferencias.leer(usuario_id(req), clave)
    ok(res, valor === undefined ? null : valor)
  } catch (e) { err(res, e.message) }
})

// PUT /:clave - body { valor }; guarda la preferencia del usuario logueado
router.put('/:clave', async (req, res) => {
  try {
    const clave = clave_valida(req, res)
    if (!clave) return
    const valor = req.body?.valor
    if (!CLAVES[clave](valor)) return err(res, 'Valor no válido')
    await sso.preferencias.guardar(usuario_id(req), clave, valor)
    ok(res, valor)
  } catch (e) { err(res, e.message) }
})
