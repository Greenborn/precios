import request from '../../helpers/requestAdmin'

export const iniciar = () => request({ url: '/estadisticas_evolucion/iniciar', method: 'post' })
export const cancelar = () => request({ url: '/estadisticas_evolucion/cancelar', method: 'post' })
export const estado = (params) => request({ url: '/estadisticas_evolucion/estado', method: 'get', params })
export const resultado = (params) => request({ url: '/estadisticas_evolucion/resultado', method: 'get', params })
export const diaria = (params) => request({ url: '/estadisticas_evolucion/diaria', method: 'get', params })
