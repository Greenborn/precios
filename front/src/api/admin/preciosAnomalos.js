import request from '../../helpers/requestAdmin'

export const get_all = (params) => request({ url: '/precios_anomalos/get_all', method: 'get', params })
export const estado = () => request({ url: '/precios_anomalos/estado', method: 'get' })
export const detectar = () => request({ url: '/precios_anomalos/detectar', method: 'post' })
export const cancelar = () => request({ url: '/precios_anomalos/cancelar', method: 'post' })
export const eliminar = (data) => request({ url: '/precios_anomalos/eliminar', method: 'post', data })
