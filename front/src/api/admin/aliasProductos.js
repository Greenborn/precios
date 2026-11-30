import request from '../../helpers/requestAdmin'

export function get_all(params) {
  return request({
    url: '/alias_productos/get_all',
    method: 'get',
    params,
  })
}

export function get_productos(params) {
  return request({
    url: '/alias_productos/productos',
    method: 'get',
    params,
  })
}

export function add_one(data) {
  return request({
    url: '/alias_productos/add_one',
    method: 'post',
    data,
  })
}

export function put_one(data) {
  return request({
    url: '/alias_productos/put_one',
    method: 'put',
    data,
  })
}

export function delete_one(data) {
  return request({
    url: '/alias_productos/delete_one',
    method: 'delete',
    data,
  })
}

// ---- Vista agrupada (mismo manejo que alias de categorias) ----
// Respuestas { stat, data } o { stat: false, text, code }. Los errores se lanzan con
// err.response.data = { message, code, existente } para que la vista los trate igual que categorias.
async function llamar(cfg) {
  const res = await request(cfg)
  if (res && res.error) {
    const err = new Error('Error al comunicarse con el servidor')
    err.response = { data: { message: 'Error al comunicarse con el servidor' } }
    throw err
  }
  if (res && res.stat === false) {
    const err = new Error(res.text || 'Operación rechazada')
    err.response = { data: { message: res.text, code: res.code, existente: res.existente } }
    throw err
  }
  return res?.data ?? res
}

export function get_nombres_alias(params) {
  return llamar({ url: '/alias_productos/agrupados/nombres', method: 'get', params })
}

export function get_productos_de_alias(alias) {
  return llamar({ url: '/alias_productos/agrupados/productos_de', method: 'get', params: { alias } })
}

export function buscar_productos_agrupados(params) {
  return llamar({ url: '/alias_productos/agrupados/productos', method: 'get', params })
}

export function crear_alias_grupo(data) {
  return llamar({ url: '/alias_productos/agrupados/crear', method: 'post', data })
}

export function eliminar_alias(alias) {
  return llamar({ url: '/alias_productos/agrupados/eliminar', method: 'post', data: { alias } })
}

export function renombrar_alias(alias, nuevo, unir = false) {
  return llamar({ url: '/alias_productos/agrupados/renombrar', method: 'post', data: { alias, nuevo, unir } })
}

export function unir_alias(aliases, nuevo) {
  return llamar({ url: '/alias_productos/agrupados/unir', method: 'post', data: { aliases, nuevo } })
}

export function actualizar_nombres_internos() {
  return llamar({ url: '/alias_productos/agrupados/actualizar_nombres_internos', method: 'post' })
}
