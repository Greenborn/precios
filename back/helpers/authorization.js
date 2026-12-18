// Control de acceso por ruta para /admin y /publico.
// La autenticación (token, sesión, SSO) la hace sso.authMiddleware del paquete
// @greenborn/express-greenborn-sso-back, y el permiso lo exige sso.requirePermission
// (modo rbac). Este módulo solo aplica la tabla `paths` de cada gate:
//   { path: "/user/info", permisos: ["usuarios.ver"], public: false }
// - public:true  -> no exige autenticación (el router inyectado puede autenticar por su cuenta)
// - sin permisos -> solo exige sesión válida
// - con permisos -> exige sesión válida y todos los permisos listados (cada ruta declara uno)
// - no declarada -> se rechaza (403)
const sso = require('../sso')

// Express (por defecto) no distingue mayusculas y tolera la barra final: la comparacion
// contra `paths` debe aplicar el mismo criterio que el router.
function normalizar_path(path) {
  return String(path).toLowerCase().replace(/\/+$/, "") || "/"
}

// `declarado` ya normalizado; un segmento ":param" admite cualquier segmento no vacio
function coincide_patron(declarado, path) {
  const esperado = declarado.split("/")
  const recibido = path.split("/")
  return esperado.length === recibido.length &&
    esperado.every((s, i) => s.startsWith(":") ? recibido[i] !== "" : s === recibido[i])
}

// Devuelve la declaracion aplicable: primero la ruta literal, luego las rutas con parametros
function buscar_ruta(paths, path) {
  const buscado = normalizar_path(path)
  return paths.find((r) => normalizar_path(r.path) === buscado) ||
    paths.find((r) => r.path.includes("/:") && coincide_patron(normalizar_path(r.path), buscado))
}

// Roles, permisos y rutas (menú) del usuario, según el esquema RBAC (roles, usuarios_roles,
// roles_permisos, permisos, roles_rutas, rutas). Se calcula una vez por request autenticado.
async function cargar_perfil_rbac(usuario_id) {
  const knex = global.knex
  const roles = await knex('usuarios_roles')
    .join('roles', 'usuarios_roles.rol_id', 'roles.id')
    .where('usuarios_roles.usuario_id', usuario_id)
    .select('roles.id', 'roles.nombre')

  const rolIds = roles.map(r => r.id)
  let permisos = []
  let rutas = []
  if (rolIds.length > 0) {
    permisos = await knex('roles_permisos')
      .join('permisos', 'roles_permisos.permiso_id', 'permisos.id')
      .whereIn('roles_permisos.rol_id', rolIds)
      .select('permisos.nombre')
      .distinct()
    rutas = await knex('roles_rutas')
      .join('rutas', 'roles_rutas.ruta_id', 'rutas.id')
      .whereIn('roles_rutas.rol_id', rolIds)
      .select('rutas.id', 'rutas.id_ruta_root', 'rutas.path', 'rutas.componente', 'rutas.icon', 'rutas.title', 'rutas.orden_visualizacion')
      .distinct()
  }
  return {
    roles: roles.map(r => r.nombre),
    permisos: permisos.map(p => p.nombre),
    rutas,
  }
}

// Rol administrador del usuario de la sesion (req.user.roles lo completa el gate)
exports.es_admin = function (request) {
  return Boolean(request.user?.roles?.includes("administrador"))
}

// Crea el middleware gate para un router (ver cabecera del módulo)
exports.crear_gate = function (paths) {
  return function gate(request, response, next) {
    const ruta = buscar_ruta(paths, request.path)
    if (!ruta) {
      const text = "Ruta no permitida"
      return response.status(403).send({ success: false, code: "FORBIDDEN_ROUTE", message: text, text })
    }
    if (ruta.public) return next()

    sso.authMiddleware(request, response, async (err) => {
      if (err) return next(err)
      try {
        // El hash de la contraseña no viaja en req.user
        const { pass, ...usuario } = request.user
        const perfil = await cargar_perfil_rbac(usuario.id)
        request.user = { ...usuario, ...perfil }
      } catch (error) {
        return next(error)
      }
      if (!ruta.permisos || ruta.permisos.length === 0) return next()
      return sso.requirePermission(...ruta.permisos)(request, response, next)
    })
  }
}
