// Precios de sucursales de negocios (branch.propietario_id no nulo).
// Estos precios SIEMPRE están vigentes en caches y buscador: no los descarta la
// ventana hoy+ayer ni la purga, y no dependen de que sean el último precio cargado
// en price_today. Para cada (product_id, branch_id) de un negocio vale el último
// registro cargado por su dueño; al cargar uno nuevo, el anterior queda invalidado (se
// reemplaza en caches y buscador).
// La fuente de los precios propios es precios_negocio: price_today solo conserva hoy y ayer para
// todos los locales (puede tener filas de negocio, pero nada depende de ellas).

// Conjunto de sucursales de negocios, para consultas síncronas (buscador, caches)
const ids_negocio = new Set()

function clave(product_id, branch_id) {
  return `${String(product_id)}|${String(branch_id)}`
}

// Carga/recarga el conjunto desde la base. Se invoca en regenerar_diccionarios.
async function cargar_ids(knex) {
  const filas = await knex('branch').select('id').whereNotNull('propietario_id')
  ids_negocio.clear()
  for (const f of filas) ids_negocio.add(String(f.id))
  return ids_negocio.size
}

function es_negocio(branch_id) {
  return ids_negocio.has(String(branch_id))
}

// Alta/baja de un local de negocio sin regenerar todo el diccionario
function marcar(branch_id, esNegocio) {
  if (esNegocio) ids_negocio.add(String(branch_id))
  else ids_negocio.delete(String(branch_id))
}

function columnas_precio() {
  return [
    'price.id as id',
    'price.id as price_id',
    'price.product_id',
    'price.price',
    'price.date_time',
    'price.time',
    'price.branch_id',
    'price.es_oferta',
    'price.confiabilidad',
    'price.notas',
    'price.url',
    'price.user_id',
    'price.user_nombre',
    'price.user_apellido',
    'products.name as product_name',
  ]
}

// Precio propio: el cargado desde el perfil del dueño para su local. Se busca en
// precios_negocio (tabla chica) y de price solo se leen esas filas por clave primaria.
// Aporte comunitario: el cargado en el local por otro usuario (price, indice por user_id).
// Los precios sin autor (importados) no cuentan como ninguno de los dos.
function filtrar_origen(consulta, tabla, comunidad) {
  const columna = comunidad ? `${tabla}.user_id` : `${tabla}.usuario_id`
  const dueño = `(SELECT propietario_id FROM branch WHERE branch.id = ${tabla}.branch_id)`
  return consulta.whereRaw(comunidad
    ? `${columna} IS NOT NULL AND ${columna} <> ${dueño}`
    : `${columna} = ${dueño}`)
}

// Origen de la consulta: `o` es la tabla que decide qué filas entran
function desde_origen(knex, comunidad) {
  return comunidad
    ? { o: 'price', consulta: knex('price') }
    : { o: 'precios_negocio', consulta: knex('precios_negocio').join('price', 'price.id', 'precios_negocio.id') }
}

// Los aportes comunitarios solo valen hoy y ayer, como en el resto de los locales
function comunitario_vigente(fecha) {
  const ayer = new Date()
  ayer.setHours(0, 0, 0, 0)
  ayer.setDate(ayer.getDate() - 1)
  return new Date(fecha) >= ayer
}

// El precio del negocio manda y el comunitario vigente viaja adjunto, sin autor. Sin precio
// propio, el comunitario vigente se muestra marcado como tal.
function unir_origenes(propio, comunidad) {
  const aporte = comunidad && comunitario_vigente(comunidad.date_time) ? comunidad : null
  if (!propio) return aporte ? { ...aporte, es_comunitario: true } : undefined
  return { ...propio, comunitario: aporte ? { price: aporte.price, date_time: aporte.date_time } : null }
}

// Consulta (builder, sin ejecutar) del último precio de cada (product_id, branch_id)
// para el conjunto de sucursales `ids`. Permite paginar/contar desde el llamador.
function consulta_ultimos_precios(knex, ids, { comunidad = false } = {}) {
  const { o, consulta } = desde_origen(knex, comunidad)
  const sub = knex(o)
    .whereIn('branch_id', ids)
    .modify(filtrar_origen, o, comunidad)
    .select('product_id', 'branch_id')
    .max('date_time as max_dt')
    .groupBy('product_id', 'branch_id')

  return consulta
    .modify(filtrar_origen, o, comunidad)
    .join(sub.as('latest'), function () {
      this.on(`${o}.product_id`, '=', 'latest.product_id')
          .on(`${o}.branch_id`, '=', 'latest.branch_id')
          .on(`${o}.date_time`, '=', 'latest.max_dt')
    })
    .join('products', 'products.id', 'price.product_id')
    .whereIn(`${o}.branch_id`, ids)
    // Desempate: si hay dos precios con la misma date_time, se queda solo el de mayor id
    .whereNotExists(function () {
      this.select(knex.raw('1')).from(`${o} as p2`)
        .whereRaw(`p2.product_id = ${o}.product_id`)
        .whereRaw(`p2.branch_id = ${o}.branch_id`)
        .whereRaw(`p2.date_time = ${o}.date_time`)
        .whereRaw(`p2.id > ${o}.id`)
        .modify(filtrar_origen, 'p2', comunidad)
    })
    .select(columnas_precio())
}

// Precio vigente de un producto en un local de negocio (undefined si no le queda ninguno)
async function ultimo_precio(knex, product_id, branch_id) {
  const ultimo = (comunidad) => {
    const { o, consulta } = desde_origen(knex, comunidad)
    return consulta
      .join('products', 'products.id', 'price.product_id')
      .where(`${o}.product_id`, product_id)
      .where(`${o}.branch_id`, branch_id)
      .modify(filtrar_origen, o, comunidad)
      .orderBy(`${o}.date_time`, 'desc')
      .orderBy(`${o}.id`, 'desc')
      .select(columnas_precio())
      .first()
  }
  return unir_origenes(await ultimo(false), await ultimo(true))
}

// Último precio de cada (product_id, branch_id) de sucursales de negocios, sin ventana
async function ultimos_precios(knex) {
  const ids = [...ids_negocio]
  if (!ids.length) return []
  const mapa = (filas) => new Map(filas.map(r => [clave(r.product_id, r.branch_id), r]))
  const propios = mapa(await consulta_ultimos_precios(knex, ids))
  const comunidad = mapa(await consulta_ultimos_precios(knex, ids, { comunidad: true }))
  return [...new Set([...propios.keys(), ...comunidad.keys()])]
    .map(k => unir_origenes(propios.get(k), comunidad.get(k)))
    .filter(Boolean)
}

// Combina filas de price_today con los precios de negocios: para una clave que es
// de un negocio gana siempre el último precio del negocio (reemplaza a price_today).
// Marca cada fila con `negocio` para que la purga y el buscador la conserven.
async function combinar(knex, filas) {
  const negocio = await ultimos_precios(knex)
  const claves = new Set(negocio.map(r => clave(r.product_id, r.branch_id)))
  const resto = filas
    .filter(f => !claves.has(clave(f.product_id, f.branch_id)))
    .map(f => ({ ...f, negocio: es_negocio(f.branch_id) }))
  return [...resto, ...negocio.map(r => ({ ...r, negocio: true }))]
}

module.exports = { comunitario_vigente, cargar_ids, es_negocio, marcar, ultimo_precio, ultimos_precios, consulta_ultimos_precios, combinar }
