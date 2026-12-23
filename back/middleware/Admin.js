let express = require('express')
let _ = require("lodash")
let router = express.Router()
const sso = require('../sso')
const { crear_gate } = require("../helpers/authorization")
module.exports = router

// Gate por ruta: autenticación con sso.authMiddleware y permisos con sso.requirePermission
// (la tabla `paths` se declara al final del archivo; el gate se resuelve en cada request)
let gate = null
router.use((req, res, next) => gate(req, res, next))

// Rutas del paquete SSO usadas: /user/login, /user/sso-profile, /user/me, /user/logout, /user/preferencias.
// No se expone /user/register: crea usuarios sin autenticación (el gate responde 403).
router.use("/user", sso.router)

router.use("/user", require("../routes/userAdmin"))
router.use("/comercios", require("../routes/comercios"))
router.use("/rbac", require("../routes/rbac"))
router.use("/alias", require("../routes/alias"))
router.use("/alias_productos", require("../routes/alias_productos"))
router.use("/categorias", require("../routes/categoriasAdmin"))
router.use("/alias_categorias", require("../routes/aliasCategorias"))
router.use("/productos_cat_nominal", require("../routes/productosCatNominal"))
router.use("/indices_precios", require("../routes/indicesPreciosAdmin"))
router.use("/precios_comunitarios", require("../routes/preciosComunitarios"))
router.use("/precios_hoy", require("../routes/preciosHoy"))
router.use("/locales", require("../routes/localesAdmin"))
router.use("/estadisticas_evolucion", require("../routes/estadisticasEvolucion"))
router.use("/precios_anomalos", require("../routes/preciosAnomalosAdmin"))
router.use("/busqueda_historica", require("../routes/busquedaHistorica"))
router.use("/preferencias", require("../routes/preferenciasUsuario"))

var paths = [
  // Auth propia del router del paquete (sso.router): login con rate limit, token validado por el paquete
  { path: "/user/login", public: true },
  { path: "/user/sso-profile", public: true },
  { path: "/user/me", public: true },
  { path: "/user/logout", public: true },
  { path: "/user/preferencias", public: true },
  { path: "/user/preferencias/:clave", public: true },
  { path: "/user/info" },
  { path: "/user/guardar_config" },
  { path: "/user/cambiar_password" },
  { path: "/user/get_all", permisos: ["usuarios.ver"] },
  { path: "/user/add_one", permisos: ["usuarios.crear"] },
  { path: "/user/put_one", permisos: ["usuarios.editar"] },
  { path: "/user/delete_one", permisos: ["usuarios.eliminar"] },
  { path: "/alias", permisos: ["productos.editar"] },
  { path: "/alias/recargar", permisos: ["productos.editar"] },
  { path: "/alias_productos/get_all", permisos: ["alias.ver"] },
  { path: "/alias_productos/productos", permisos: ["alias.ver"] },
  { path: "/alias_productos/add_one", permisos: ["alias.crear"] },
  { path: "/alias_productos/put_one", permisos: ["alias.editar"] },
  { path: "/alias_productos/delete_one", permisos: ["alias.eliminar"] },
  { path: "/alias_productos/agrupados/nombres", permisos: ["alias.ver"] },
  { path: "/alias_productos/agrupados/productos_de", permisos: ["alias.ver"] },
  { path: "/alias_productos/agrupados/productos", permisos: ["alias.ver"] },
  { path: "/alias_productos/agrupados/crear", permisos: ["alias.crear"] },
  { path: "/alias_productos/agrupados/eliminar", permisos: ["alias.eliminar"] },
  { path: "/alias_productos/agrupados/renombrar", permisos: ["alias.editar"] },
  { path: "/alias_productos/agrupados/unir", permisos: ["alias.editar"] },
  { path: "/alias_productos/agrupados/actualizar_nombres_internos", permisos: ["alias.editar"] },
  { path: "/rbac/get_roles", permisos: ["roles.ver"] },
  { path: "/rbac/nuevo_rol", permisos: ["roles.crear"] },
  { path: "/rbac/editar_rol", permisos: ["roles.editar"] },
  { path: "/rbac/eliminar_rol", permisos: ["roles.eliminar"] },
  { path: "/rbac/asignar_permiso_rol", permisos: ["roles.editar"] },
  { path: "/rbac/asignar_usuario_rol", permisos: ["usuarios.editar"] },
  { path: "/rbac/get_permisos", permisos: ["permisos.ver"] },
  { path: "/rbac/nuevo_permiso", permisos: ["permisos.crear"] },
  { path: "/rbac/editar_permiso", permisos: ["permisos.editar"] },
  { path: "/rbac/eliminar_permiso", permisos: ["permisos.eliminar"] },
  { path: "/rbac/get_rutas", permisos: ["rutas.ver"] },
  { path: "/rbac/nueva_ruta", permisos: ["rutas.crear"] },
  { path: "/rbac/editar_ruta", permisos: ["rutas.editar"] },
  { path: "/rbac/eliminar_ruta", permisos: ["rutas.eliminar"] },
  { path: "/categorias/get_all", permisos: ["categorias.ver"] },
  { path: "/categorias/productos_categoria", permisos: ["categorias.ver"] },
  { path: "/categorias/productos_disponibles", permisos: ["categorias.ver"] },
  { path: "/categorias/categorias_disponibles", permisos: ["categorias.ver"] },
  { path: "/categorias/arbol", permisos: ["categorias.ver"] },
  { path: "/categorias/add_one", permisos: ["categorias.crear"] },
  { path: "/categorias/put_one", permisos: ["categorias.editar"] },
  { path: "/categorias/delete_one", permisos: ["categorias.eliminar"] },
  { path: "/categorias/add_producto", permisos: ["categorias.editar"] },
  { path: "/categorias/remove_producto", permisos: ["categorias.editar"] },
  { path: "/alias_categorias/list", permisos: ["alias_categorias.listar"] },
  { path: "/alias_categorias/agrupados/categorias", permisos: ["alias_categorias.listar"] },
  { path: "/alias_categorias/agrupados/nombres", permisos: ["alias_categorias.listar"] },
  { path: "/alias_categorias/agrupados/categorias_de", permisos: ["alias_categorias.listar"] },
  { path: "/alias_categorias/agrupados/crear", permisos: ["alias_categorias.crear"] },
  { path: "/alias_categorias/agrupados/arbol", permisos: ["alias_categorias.listar"] },
  { path: "/alias_categorias/agrupados/padre", permisos: ["alias_categorias.editar"] },
  { path: "/alias_categorias/agrupados/renombrar", permisos: ["alias_categorias.editar"] },
  { path: "/alias_categorias/agrupados/eliminar", permisos: ["alias_categorias.eliminar"] },
  // Solo sesion aca: el permiso lo exige sso.requirePermission dentro del router CRUD
  { path: "/alias_categorias" },
  { path: "/alias_categorias/:id" },
  { path: "/productos_cat_nominal/alias_productos", permisos: ["productos_cat_nominal.ver"] },
  { path: "/productos_cat_nominal/alias_categorias", permisos: ["productos_cat_nominal.ver"] },
  { path: "/productos_cat_nominal/alias_productos_de_categoria", permisos: ["productos_cat_nominal.ver"] },
  { path: "/productos_cat_nominal/relacionar", permisos: ["productos_cat_nominal.editar"] },
  { path: "/indices_precios/get_all", permisos: ["indices_precios.ver"] },
  { path: "/indices_precios/alias_categoria_disponibles", permisos: ["indices_precios.ver"] },
  { path: "/indices_precios/add_one", permisos: ["indices_precios.crear"] },
  { path: "/indices_precios/put_one", permisos: ["indices_precios.editar"] },
  { path: "/indices_precios/delete_one", permisos: ["indices_precios.eliminar"] },
  { path: "/precios_comunitarios/list", permisos: ["precios.listar"] },
  // Solo sesion aca: GET y DELETE exigen permiso con sso.requirePermission en el router
  { path: "/precios_comunitarios/:id" },
  { path: "/precios_hoy/list", permisos: ["precios_hoy.listar"] },
  { path: "/precios_anomalos/get_all", permisos: ["precios_anomalos.ver"] },
  { path: "/precios_anomalos/estado", permisos: ["precios_anomalos.ver"] },
  { path: "/precios_anomalos/detectar", permisos: ["precios_anomalos.ejecutar"] },
  { path: "/precios_anomalos/cancelar", permisos: ["precios_anomalos.ejecutar"] },
  { path: "/precios_anomalos/eliminar", permisos: ["precios.eliminar"] },
  { path: "/estadisticas_evolucion/estado", permisos: ["estadisticas.ver"] },
  { path: "/estadisticas_evolucion/resultado", permisos: ["estadisticas.ver"] },
  { path: "/estadisticas_evolucion/diaria", permisos: ["estadisticas.ver"] },
  { path: "/estadisticas_evolucion/iniciar", permisos: ["estadisticas.ejecutar"] },
  { path: "/estadisticas_evolucion/cancelar", permisos: ["estadisticas.ejecutar"] },
  // Solo sesion: preferencias del propio usuario (el id sale del token, no del request)
  { path: "/preferencias/:clave" },
  { path: "/busqueda_historica/buscar", permisos: ["busquedas.ver"] },
  { path: "/locales/get_all", permisos: ["locales.ver"] },
  { path: "/locales/put_one", permisos: ["locales.editar"] },
  { path: "/comercios", public: true },
]

gate = crear_gate(paths)
