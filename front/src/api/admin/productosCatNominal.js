// Vista "Productos Cat Nominal". Respuestas { stat, data } o { stat: false, text }.
import request from '../../helpers/requestAdmin'

async function llamar(cfg) {
  const res = await request(cfg)
  if (res && res.error) {
    const err = new Error('Error al comunicarse con el servidor')
    err.response = { data: { message: 'Error al comunicarse con el servidor' } }
    throw err
  }
  if (res && res.stat === false) {
    const err = new Error(res.text || 'Operación rechazada')
    err.response = { data: { message: res.text } }
    throw err
  }
  return res?.data ?? res
}

export function get_alias_productos(params) {
  return llamar({ url: '/productos_cat_nominal/alias_productos', method: 'get', params })
}

export function get_alias_categorias(params) {
  return llamar({ url: '/productos_cat_nominal/alias_categorias', method: 'get', params })
}

export function get_alias_productos_de_categoria(alias_categoria) {
  return llamar({ url: '/productos_cat_nominal/alias_productos_de_categoria', method: 'get', params: { alias_categoria } })
}

export function relacionar(alias_producto, alias_categoria) {
  return llamar({ url: '/productos_cat_nominal/relacionar', method: 'post', data: { alias_producto, alias_categoria } })
}
