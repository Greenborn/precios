import request from '../../helpers/requestAdmin'

// Preferencias del usuario logueado (se identifica por el token, no por id)
export const leerPreferencia = (clave) => request({ url: `/preferencias/${clave}`, method: 'get' })
export const guardarPreferencia = (clave, valor) => request({ url: `/preferencias/${clave}`, method: 'put', data: { valor } })
