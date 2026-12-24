// Campos monetarios de las tablas del admin. Se listan por nombre de campo porque el back
// no envía un tipo "moneda" en fields_def.
import { formatMoneda } from './formatter'

export const CAMPOS_MONETARIOS = ['price', 'precio_anterior']

// Agrega la clase gb-money (alineación derecha, monoespaciada) a las columnas monetarias.
export function marcarMonetarios(fields_def = []) {
  return fields_def.map((f) => (
    CAMPOS_MONETARIOS.includes(f.field)
      ? { ...f, css: [f.css, 'gb-money'].filter(Boolean).join(' ') }
      : f
  ))
}

// valueFormatters para <TableEditor :config>: formatea cada celda monetaria con formatMoneda.
// La salida se inserta como HTML; formatMoneda no produce caracteres especiales de HTML.
export function formateadoresMonetarios() {
  const out = {}
  for (const campo of CAMPOS_MONETARIOS) out[campo] = (row) => formatMoneda(row[campo])
  return out
}

// Envuelve el adaptador HTTP de CrudModulo: en cada listado agrega "<campo>_etiqueta"
// (que CrudModulo muestra en la celda) y la clase gb-money a las columnas monetarias.
export function crudHttpMonetario(crudHttp) {
  return {
    ...crudHttp,
    async get(url, cfg) {
      const res = await crudHttp.get(url, cfg)
      const data = res?.data
      if (!data || !Array.isArray(data.rows)) return res
      data.rows = data.rows.map((r) => {
        const row = { ...r }
        for (const campo of CAMPOS_MONETARIOS) {
          if (campo in row) row[`${campo}_etiqueta`] = formatMoneda(row[campo])
        }
        return row
      })
      if (Array.isArray(data.fields_def)) data.fields_def = marcarMonetarios(data.fields_def)
      return res
    },
  }
}
