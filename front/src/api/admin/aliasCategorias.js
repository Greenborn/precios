// API de alias de categorías: rutas del paquete express-greenborn-crud (montadas en /admin/alias_categorias).
// Los métodos de crudHttp RECHAZAN ante error; el detalle viene en err.response.data.message.
import { crudHttp } from '@/helpers/crudHttp'

const BASE = '/alias_categorias'

// Resuelve con { status, data: { rows, totalRecords, fields_def, ... } }
export function get_all(params) {
  return crudHttp.get(`${BASE}/list`, { params })
}

export function add_one(data) {
  return crudHttp.post(`${BASE}/`, data)
}

export function put_one(id, data) {
  return crudHttp.put(`${BASE}/${id}`, data)
}

export function delete_one(id) {
  return crudHttp.delete(`${BASE}/${id}`)
}

// Vista agrupada: un alias (nombre) asociado a varias categorías
export function buscar_categorias(params) {
  return crudHttp.get(`${BASE}/agrupados/categorias`, { params })
}

export function get_nombres_alias() {
  return crudHttp.get(`${BASE}/agrupados/nombres`)
}

export function get_categorias_de_alias(alias) {
  return crudHttp.get(`${BASE}/agrupados/categorias_de`, { params: { alias } })
}

export function crear_alias_grupo(data) {
  return crudHttp.post(`${BASE}/agrupados/crear`, data)
}

// Jerarquia de alias: todos los alias con su alias padre (null = raiz)
export function get_arbol_alias() {
  return crudHttp.get(`${BASE}/agrupados/arbol`)
}

// Fija el alias padre de un alias (padre null = pasa a raiz)
export function set_padre_alias(alias, padre) {
  return crudHttp.put(`${BASE}/agrupados/padre`, { alias, padre })
}
