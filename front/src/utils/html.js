// Escapa texto de usuario o del servidor antes de insertarlo en un mensaje que se renderiza como HTML
const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export const escapar_html = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ENTIDADES[c])
