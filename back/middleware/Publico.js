
let express = require('express')
let _ = require("lodash")
let router = express.Router()
const { crear_gate } = require("../helpers/authorization")

module.exports = router

// Gate por ruta (sso.authMiddleware + permisos); `paths` se declara al final del archivo
let gate = null
router.use(function (request, response, next) {
  console.log("Precios middleware", request.path)
  gate(request, response, next)
})


router.use("/busqueda", require("../routes/busqueda"))
router.use("/estadistica", require("../routes/estadistica"))
router.use("/categorias", require("../routes/categorias"))
router.use("/productos", require("../routes/productos"))
router.use("/chatbot", require("../routes/chatbot"))

router.get("/health", (request, response) => {
  response.status(200).send({ stat: true, status: "ok" })
})

var paths = [
  { path: "/health", public: true },
  { path: "/busqueda/precios", public: true },
  { path: "/busqueda/promociones", public: true },
  { path: "/chatbot/chat_bot_rsp", public: true },
  { path: "/busqueda/comercios_promociones", public: true },
  { path: "/busqueda/info_comercio", public: true },
  { path: "/estadistica/data", public: true },
  { path: "/estadistica/precios_usuarios", public: true },
  { path: "/categorias/all", public: true },
  { path: "/categorias/get_empresas_categoria", public: true },
  { path: "/categorias/get_categoria_empresa", public: true },
  { path: "/categorias/get_sub_categorias", public: true },
  { path: "/productos/all", public: true },
  { path: "/productos/importar", public: true },
  { path: "/productos/importar_alquiler", public: true },
  { path: "/productos/importar_oferta", public: true },
  // Solo sesion
  { path: "/busqueda/sugerencias", public: true },
  { path: "/busqueda/sugerencias_comercios", public: true },
  { path: "/busqueda/sugerencias_direcciones", public: true },
  { path: "/productos/regenerar_price_today" },
  { path: "/productos/cargar_nuevo_precio" },
  { path: "/productos/cargar_precios_formulario" },
  { path: "/productos/cargar_precios_negocio" },
]

gate = crear_gate(paths)
