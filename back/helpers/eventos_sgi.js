// Puente hacia el paquete de eventos y errores del SGI.
// Hoy usa la copia en ../vendor/express-greenborn-sgi-eventos. Cuando se publique
// @greenborn/express-greenborn-sgi-eventos, cambiar el require por el nombre del paquete
// y borrar la carpeta vendor (ver nota en el repo de paquetes).
const sgi = require('../vendor/express-greenborn-sgi-eventos/src')

module.exports = sgi.crear()
