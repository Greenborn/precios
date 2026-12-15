// Adaptador del índice de búsqueda de productos (paquete @greenborn/greenborn-busqueda-memoria).
// El paquete guarda la lógica genérica (normalización, ranking, sugerencias, índice);
// aquí quedan las reglas de Greenborn: forma de la entrada, nombre interno compartido,
// precios de negocios, purga por ventana de fechas y orden de desempate.
const { crearBuscador, normalizar, tokenizar } = require('@greenborn/greenborn-busqueda-memoria')
const precios_negocio = require('./precios_negocio')
const { internar } = require('../helpers/internar')

// Palabras vacías comunes en español: no aportan a la búsqueda
const PALABRAS_VACIAS = ['de','del','el','la','los','las','un','una','unos','unas',
  'y','o','u','e','a','al','en','por','para','su','sus','lo','que','se']
const MAX_PALABRAS_BUSQUEDA = 5

function clave(product_id, branch_id) {
  return String(product_id) + '|' + String(branch_id)
}

const buscador = crearBuscador({
  clave: (e) => clave(e.product_id, e.branch_id),
  nombre: (e) => e.name,
  precio: (e) => e.price,
  palabrasVacias: PALABRAS_VACIAS,
  maxPalabras: MAX_PALABRAS_BUSQUEDA,
  desempatar: (a, b) =>
    String(a.product_id).localeCompare(String(b.product_id))
    || String(a.branch_id).localeCompare(String(b.branch_id))
    || String(a.date_time).localeCompare(String(b.date_time)),
})

exports.normalizar = normalizar
exports.tokenizar = function (termino, quitar_vacias = true) {
  return tokenizar(termino, {
    palabrasVacias: PALABRAS_VACIAS,
    maxPalabras: MAX_PALABRAS_BUSQUEDA,
    quitarVacias: quitar_vacias,
  })
}

// Nombre con el que un producto se muestra y se busca: si tiene nombre interno
// (compartido entre variantes) reemplaza al propio.
function crear_entrada(p, nombre_propio) {
  const interno = String(global.products_diccio_id?.[p.product_id]?.nombre_interno || '').trim()
  const nombre = interno || nombre_propio
  return {
    'compartido': !!interno,
    'name':       internar(nombre),
    'product_id': internar(p.product_id),
    'price':      p.price,
    'branch_id':  internar(p.branch_id),
    'date_time':  p.date_time,
    'time':       p.time,
    'url':        p.url || null,
    'user_id':        internar(p.user_id || null),
    'user_nombre':    internar(p.user_nombre || null),
    'user_apellido':  internar(p.user_apellido || null),
    'negocio':        !!p.negocio,
    'es_comunitario': !!p.es_comunitario,
    'comunitario':    p.comunitario || null,
  }
}

exports.inicializa_buscador = async function() {
  console.log('Generando estructura de busqueda')
  // Usar price_today para inicializar el buscador
  const filasHoy = await global.knex('price_today').select()
    .orderBy('date_time', 'desc')
    .orderBy('price', 'asc')
    .where('price', '<>', 0)
  // Precios de negocios incluidos siempre (ver controllers/precios_negocio.js)
  const productosHoy = (await precios_negocio.combinar(global.knex, filasHoy))
    .filter(r => Number(r.price) !== 0)
  const entradas = []
  for (const fila of productosHoy) {
    if (!fila.product_name) continue
    entradas.push(crear_entrada(fila, fila.product_name))
  }
  // Se reconstruye desde cero: regenerar_diccionarios se invoca en caliente
  // (ABM alias, categorías, comercios) y sin reset se duplicaban entradas.
  buscador.reconstruir(entradas)
  console.log('estructura de busqueda generada basada en price_today.')
}

/**
 * Elimina un producto específico de la estructura de búsqueda
 */
exports.eliminar_de_buscador = function(product_id, branch_id) {
  buscador.eliminar(clave(product_id, branch_id))
}

/**
 * Agrega o actualiza un producto. Si ya existe el mismo product_id + branch_id, lo reemplaza.
 * Devuelve false si faltan product_name, product_id o branch_id.
 */
exports.agregar_a_buscador = function(producto) {
  if (!producto.product_name || !producto.product_id || !producto.branch_id) {
    console.log('[busqueda_productos] Error: faltan campos requeridos para agregar al buscador')
    return false
  }
  const nombre = producto.product_name
  const entrada = crear_entrada({
    ...producto,
    negocio: producto.negocio || precios_negocio.es_negocio(producto.branch_id),
  }, nombre)
  buscador.agregar(entrada)
  console.log(`[busqueda_productos] Producto agregado/actualizado en buscador: ${entrada.name} (${producto.product_id} - ${producto.branch_id})`)
  return true
}

/**
 * Quita del índice las entradas con date_time anterior a `limite`, igual que la
 * limpieza de price_today (ventana hoy+ayer) que hacen los importadores en BD.
 * Los precios de negocios no se purgan por antigüedad.
 */
exports.purgar_anteriores = function(limite) {
  const lim = new Date(limite).getTime()
  return buscador.purgar(item => {
    const t = new Date(item.date_time).getTime()
    return (!item.negocio || item.es_comunitario) && !isNaN(t) && t < lim
  })
}

// Las variantes con el mismo nombre interno son un único producto: por cada local
// queda solo la de menor precio (la más reciente si empatan). Conserva el orden recibido.
// Aplicar después de filtrar vigencia, para que un precio vencido no oculte uno vigente.
function precio_num(e) {
  const p = Number(e.price)
  // -1 = precio no disponible: va al final, igual que en ordenar() del router
  return Number.isFinite(p) && p !== -1 ? p : Infinity
}
exports.unificar_compartidos = function(items) {
  const clave_de = e => normalizar(e.name) + '|' + String(e.branch_id)
  const elegidos = new Map()
  for (const e of items) {
    if (!e.compartido) continue
    const k = clave_de(e)
    const actual = elegidos.get(k)
    if (!actual || precio_num(e) < precio_num(actual)
      || (precio_num(e) === precio_num(actual) && new Date(e.date_time) > new Date(actual.date_time)))
      elegidos.set(k, e)
  }
  return items.filter(e => !e.compartido || elegidos.get(clave_de(e)) === e)
}

// Búsqueda AND por palabras (todas deben aparecer), orden por precio ascendente.
exports.busqueda = async function( termino, limit = -1 ) {
  return buscador.ranking(termino, 'precio_asc')
    .filter(r => r.grupo === 1)
    .map(r => mapear_resultado(r.item))
}

// Ranking de la búsqueda de productos (grupo, coincidencias, precio, desempate fijo).
exports.busqueda_ranking = function( termino, orden ) {
  return buscador.ranking(termino, orden).map(({ item, grupo, coincidencias }) => ({
    ...mapear_resultado(item),
    'grupo': grupo,
    'coincidencias': coincidencias,
  }))
}

function mapear_resultado(e) {
  return {
    'id':e.id,
    'name':e.name,
    'price':e.price,
    'branch_id':e.branch_id,
    'product_id':e.product_id,
    'date_time':e.date_time,
    'time':e.time,
    'url':e.url,
    'user_id':e.user_id,
    'user_nombre':e.user_nombre,
    'user_apellido':e.user_apellido,
    'compartido': e.compartido,
    'es_comunitario':e.es_comunitario,
    'comunitario':e.comunitario
  }
}

// Sugerencias de autocompletado: nombres distintos que contienen todas las palabras del término.
exports.sugerencias = function( termino, limit = 8 ) {
  return buscador.sugerencias(termino, limit)
}
