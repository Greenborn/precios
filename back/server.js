require("dotenv").config({ path: '.env' })
const busqueda_productos = require("./controllers/busqueda_productos")
const sync_cache = require("./controllers/sync_cache")
const categorias_cache = require("./controllers/categorias_cache")
const precios_negocio = require("./controllers/precios_negocio")
const alias_busqueda_ctrl = require("./controllers/alias_busqueda")
const sincronizacion_precios = require("./controllers/sincronizacion_precios")
const { internar, reiniciar: reiniciar_pool } = require("./helpers/internar")
const { spawn } = require('child_process')
const path = require('path')

//conexion a base de datos
let conn_obj = {
  host: process.env.mysql_host,
//  port: process.env.mysql_port,
  user: process.env.mysql_user,
  password: process.env.mysql_password,
  database: process.env.mysql_database,
  supportBigNumbers: true,
  bigNumberStrings: true,
  typeCast: function (field, next) {
      if (field.type == "NEWDECIMAL") {
          var value = field.string();
          return (value === null) ? null : Number(value);
      }
      return next();
  }

}

global.knex = require('knex')({
  client: 'mysql2',
  connection: conn_obj,
  pool: { min: 0, max: 1000, "propagateCreateError": false },
  // Ruta absoluta: las migraciones se aplican al iniciar sin depender del cwd del proceso (PM2)
  migrations: { directory: path.join(__dirname, 'migrations'), tableName: 'knex_migrations' }
});
global.branchs_diccio = {}
global.branch_enterprice_diccio = {}
global.alias_busqueda = {}
global.enterprice_diccio = {}
global.category_diccio = {}
global.precios_diccio = {}
global.products_diccio = {}
global.products_diccio_id = {}
global.products_category_diccio = { by_product_id: {}, by_category_id: {} }

// Configurar zona horaria del proceso para Argentina (UTC-3)
process.env.TZ = 'America/Argentina/Buenos_Aires';

// Ejecutar servicio de actualización de precios en paralelo
const scriptPath = path.join(__dirname, '..', 'extra_services', 'setup_and_run.sh')
const setupProcess = spawn('bash', [scriptPath], {
  cwd: path.join(__dirname, '..', 'extra_services'),
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: false
})

setupProcess.stdout.on('data', (data) => {
  console.log(`[setup_and_run.sh] ${data.toString().trim()}`)
})

setupProcess.stderr.on('data', (data) => {
  console.error(`[setup_and_run.sh ERROR] ${data.toString().trim()}`)
})

setupProcess.on('error', (error) => {
  console.error(`[setup_and_run.sh] Error al ejecutar: ${error.message}`)
})

setupProcess.on('exit', (code, signal) => {
  if (code !== null) {
    console.log(`[setup_and_run.sh] Proceso finalizado con código: ${code}`)
  } else {
    console.log(`[setup_and_run.sh] Proceso finalizado por señal: ${signal}`)
  }
})

console.log('[setup_and_run.sh] Servicio de actualización de precios iniciado en paralelo')

//Es de esperar que en 3s ya tenemos conexion disponible
setTimeout(async () => {
  await base_de_datos_iniciada()
}, 2000)

async function generar_diccio_precios(precios_hoy){
  for (let i=0; i < precios_hoy.length; i++){
    if (global.precios_diccio[precios_hoy[i].product_id] == undefined){
      global.precios_diccio[precios_hoy[i].product_id] = []
    }

    // Misma forma (y luego mismo objeto) que usa la cache por categoría
    global.precios_diccio[precios_hoy[i].product_id].push(sync_cache.normalizar_item(precios_hoy[i]))
  }
}

// Función para regenerar diccionarios y estructuras de datos
async function regenerar_diccionarios(){
  console.log('[regenerar_diccionarios] Iniciando regeneración de diccionarios...')
  
  // Limpiar diccionarios existentes
  global.precios_diccio = {}
  global.branchs_diccio = {}
  global.branch_enterprice_diccio = {}
  global.alias_busqueda = {}
  global.enterprice_diccio = {}
  global.category_diccio = {}
  global.products_diccio = {}
  global.products_diccio_id = {}
  global.diccio_name_category = {}
  reiniciar_pool()
  
  console.log('[regenerar_diccionarios] Cargando datos desde la base de datos...')
  
  let locales = await global.knex('branch').select()
  let enterprice = await global.knex('enterprice').select()
  let category = await global.knex('category').select()
  // Solo las columnas que se cachean
  let productos_todos = await global.knex('products').select('id', 'name', 'nombre_interno')
  let precios_hoy = await global.knex('price_today').select()
  // Precios de negocios: siempre vigentes (sin ventana), reemplazan a price_today
  await precios_negocio.cargar_ids(global.knex)
  precios_hoy = await precios_negocio.combinar(global.knex, precios_hoy)
  let product_category = await global.knex('product_category').select()

  console.log('[regenerar_diccionarios] Generando diccionario de precios...')
  if (precios_hoy)
    await generar_diccio_precios(precios_hoy)

  console.log('[regenerar_diccionarios] Generando diccionario de productos por categoría...')
  await sync_cache.construir_categorias()

  console.log('[regenerar_diccionarios] Generando diccionario de categorías...')
  categorias_cache.cargar(category, product_category)

  if (product_category && locales && enterprice){
    console.log('[regenerar_diccionarios] Generando diccionarios de empresas y sucursales...')
    
    for (let i=0; i < enterprice.length; i++){
      global.enterprice_diccio[Number(enterprice[i].id)] = enterprice[i]
      global.branch_enterprice_diccio[Number(enterprice[i].id)] = []
    }

    for (let i=0; i < locales.length; i++){
      global.branchs_diccio[Number(locales[i].id)] = locales[i]
      // El local "sin local" resuelve su comercio, pero no integra la lista pública de locales
      if (!locales[i].sin_local)
        global.branch_enterprice_diccio[Number(locales[i].enterprise_id)].push( locales[i] )
    }

    console.log('[regenerar_diccionarios] Generando diccionarios de productos...')
    // products_diccio se keya por nombre de producto (la resolución de nombres
    // es siempre por nombre exacto; un alias puede apuntar a varios productos)
    for (let i=0; i < productos_todos.length; i++){
      const clave = productos_todos[i].name.normalize('NFD')
                    .replace(/([^n\u0300-\u036f]|n(?!\u0303(?![\u0300-\u036f])))[\u0300-\u036f]+/gi,"$1")
                    .normalize().toLowerCase()
      const { id, nombre_interno } = productos_todos[i]
      if (!global.products_diccio[clave])
        global.products_diccio[clave] = { id: internar(id) }
      // El buscador solo consulta el nombre interno: el resto de los productos no se guarda
      if (nombre_interno)
        global.products_diccio_id[id] = { nombre_interno: internar(nombre_interno) }
    }
    
    console.log('[regenerar_diccionarios] Inicializando buscador...')
    await busqueda_productos.inicializa_buscador()
  }
  
  await recargar_alias_busqueda()

  console.log('[regenerar_diccionarios] ✓ Regeneración completada exitosamente')
  console.log(`[regenerar_diccionarios] Estadísticas:`)
  console.log(`  - Precios: ${Object.keys(global.precios_diccio).length}`)
  console.log(`  - Productos: ${Object.keys(global.products_diccio).length}`)
  console.log(`  - Sucursales: ${Object.keys(global.branchs_diccio).length}`)
  console.log(`  - Empresas: ${Object.keys(global.enterprice_diccio).length}`)
  console.log(`  - Categorías: ${Object.keys(global.category_diccio).length}`)
}

// Quita de buscador y caches los precios con date_time anterior al inicio de ayer
function purgar_caches_vencidas(){
  try {
    let AYER = new Date()
    AYER.setHours(0,0,0,0)
    AYER.setDate(AYER.getDate() - 1)
    const quitados = busqueda_productos.purgar_anteriores(AYER)
    const lim = AYER.getTime()
    // Los precios de negocios (r.negocio) no se purgan por antigüedad
    const vigente = r => (r.negocio === true && !r.es_comunitario) || (() => { const t = new Date(r.date_time).getTime(); return isNaN(t) || t >= lim })()
    for (const pid in global.precios_diccio) {
      global.precios_diccio[pid] = global.precios_diccio[pid].filter(vigente)
      if (global.precios_diccio[pid].length === 0) delete global.precios_diccio[pid]
    }
    const by_cat = global.products_category_diccio.by_category_id
    for (const cid in by_cat) by_cat[cid] = by_cat[cid].filter(vigente)
    if (quitados.length) console.log(`[purgar_caches] ${quitados.length} precios vencidos quitados del buscador`)
  } catch (error) {
    console.log('[purgar_caches] error', error)
  }
}

// Recarga en memoria el diccionario alias_busqueda (termino inicial -> termino final)
async function recargar_alias_busqueda(){
  const cantidad = await alias_busqueda_ctrl.recargar()
  console.log(`[alias_busqueda] ${cantidad} alias cargados en memoria`)
  return cantidad
}

async function base_de_datos_iniciada(){
  console.log('se establecio conexion DB')

  // Ejecutar migraciones pendientes automáticamente
  try {
    await knex.migrate.latest()
    console.log('[migrate] Migraciones ejecutadas correctamente')
  } catch (err) {
    console.error('[migrate] Error al ejecutar migraciones:', err)
  }

  // Seed idempotente de RBAC (rol administrador, permisos, rutas y admin por defecto)
  try {
    const { seed_rbac } = require('./scripts/seed_rbac')
    await seed_rbac()
    console.log('[seed_rbac] Seed RBAC ejecutado correctamente')
  } catch (err) {
    console.error('[seed_rbac] Error al ejecutar seed:', err)
  }

  // Jobs de estadisticas que quedaron a medias por un reinicio
  try { await require('./helpers/evolucion_precios').marcar_interrumpidos() } catch (err) { console.error('[evolucion_precios]', err.message) }

  let app_API = require('express')();
  let server_API = require('http').Server(app_API);

  //CORS
  let cors_origin = process.env.cors_origin.split(' ')
  let cors = require('cors')
  let corsOptions = {
    credentials: true,
    origin: cors_origin
  }
  app_API.use(cors(corsOptions))

  //FORMATEO
  let bodyParser = require("body-parser")
  app_API.use(bodyParser.json({limit: '50mb'}))

  //MIDLEWARE
  app_API.use("/publico", require("./middleware/Publico"))
  app_API.use("/admin", require("./middleware/Admin"))

  //ÁREA PRIVADA DEL NEGOCIO: locales, perfil y foto por artículo (auth propia por ruta)
  app_API.use("/uploads", require('express').static(require('./config/negocio').UPLOADS_DIR))
  app_API.use("/api", require("./routes/negocio"))

  //RUTA INTERNA (solo para procesos internos, protegida por clave)
  const INTERNAL_SYNC_KEY = process.env.internal_sync_key
  app_API.post("/interno/sync_cache", async (req, res) => {
    try {
      const key = req.get('x-internal-key')
      if (!INTERNAL_SYNC_KEY || key !== INTERNAL_SYNC_KEY) {
        return res.status(401).send({ stat: false, error: "unauthorized" })
      }
      const ph = req.body
      if (!ph || !ph.product_id || !ph.branch_id) {
        return res.status(400).send({ stat: false, error: "campos faltantes" })
      }
      if (!global.precios_diccio || !global.products_category_diccio) {
        return res.status(500).send({ stat: false, error: "diccionarios no inicializados" })
      }
      ph.product_id = String(ph.product_id)
      ph.branch_id = String(ph.branch_id)
      // Los precios importados por el servicio Python se ven en el momento en buscador y
      // caches. En locales de negocio se releen de `price`.
      await sincronizacion_precios.aplicar_precio(ph)
      res.status(200).send({ stat: true })
    } catch (error) {
      console.log("[interno/sync_cache] error", error)
      res.status(500).send({ stat: false, error: "error interno" })
    }
  })

  //ERRORES AL SGI: captura de errores no controlados, consola y middleware de errores (después de las rutas)
  const eventos_sgi = require('./helpers/eventos_sgi')
  eventos_sgi.capturarErroresGlobales()
  eventos_sgi.capturarConsoleError()
  app_API.use(eventos_sgi.middlewareErrores())

  server_API.listen(process.env.service_port_api)
  console.log('Servidor escuchando en: ',process.env.service_port_api)

  // Aviso al SGI de inicio del servicio (no bloqueante: no retrasa el arranque)
  Promise.resolve()
    .then(() => eventos_sgi.evento('inicio_servicio', 'Servicio iniciado', {
      puerto: process.env.service_port_api,
      version: require('./package.json').version
    }))
    .catch(() => {})

  // Inicializar diccionarios y estructuras de datos
  await regenerar_diccionarios()

  // Mantener las caches en memoria alineadas con la ventana de price_today (hoy+ayer):
  // en BD la limpieza la hacen los importadores; acá se replica periódicamente.
  setInterval(purgar_caches_vencidas, 15 * 60 * 1000)

  // La actualización de price_today debe ejecutarse manualmente o encolando la tarea
  // node scripts/recrear_price_today.js o POST /publico/productos/regenerar_price_today (agrega elemento a la cola)
  console.log('[price_today] Para actualizar price_today:')
  console.log('  - Manualmente: node scripts/recrear_price_today.js')
  console.log('  - Mediante API (encolar): POST /publico/productos/regenerar_price_today con sesión y key válida')
}

// Exportar funciones para uso externo
module.exports = { regenerar_diccionarios, recargar_alias_busqueda }
