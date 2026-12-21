// Mapa de componentes de administracion.
// Las claves deben coincidir con el campo "componente" de la tabla `rutas`
// que el backend devuelve dentro de userInfo.rutas.
// Carga diferida: cada ABM se descarga en su propio chunk al navegar a la ruta.
export const referencias_componentes = {
  Dasboard: () => import('./admin/Dasboard.vue'),
  AbmAdmins: () => import('./admin/abmAdmin/AbmAdmins.vue'),
  AbmRoles: () => import('./admin/acceso/abmRoles/AbmRoles.vue'),
  AbmPermisos: () => import('./admin/acceso/abmPermisos/AbmPermisos.vue'),
  AbmRutas: () => import('./admin/acceso/abmRutas/AbmRutas.vue'),
  AbmPreciosComunitarios: () => import('./admin/abmPrecios/AbmPreciosComunitarios.vue'),
  AbmPreciosHoy: () => import('./admin/abmPreciosHoy/AbmPreciosHoy.vue'),
  AbmAliasProductos: () => import('./admin/abmAliasProductos/AbmAliasProductos.vue'),
  AbmCategorias: () => import('./admin/abmCategorias/AbmCategorias.vue'),
  AbmAliasCategorias: () => import('./admin/abmAliasCategorias/AbmAliasCategorias.vue'),
  ProductosCatNominal: () => import('./admin/abmProductosCatNominal/ProductosCatNominal.vue'),
  AbmIndicesPrecios: () => import('./admin/abmIndicesPrecios/AbmIndicesPrecios.vue'),
  AbmLocales: () => import('./admin/abmLocales/AbmLocales.vue'),
  EvolucionPrecios: () => import('./admin/estadisticas/EvolucionPrecios.vue'),
  AbmPreciosAnomalos: () => import('./admin/abmPreciosAnomalos/AbmPreciosAnomalos.vue'),
  BusquedaHistorica: () => import('./admin/busquedaHistorica/BusquedaHistorica.vue'),
  ConfigCuenta: () => import('./admin/cuenta/ConfigCuenta.vue'),
}
