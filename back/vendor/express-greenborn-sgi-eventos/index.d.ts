// Tipos propios (sin depender de @types/express).
export type ErrorRequestHandler = (
  err: any,
  req: { method: string; route?: { path?: string }; baseUrl?: string },
  res: { headersSent: boolean; status(code: number): { send(body: unknown): unknown } },
  next: (err?: unknown) => void,
) => void

export interface OpcionesSgi {
  /** URL del endpoint de eventos del SGI. Por defecto, process.env.SGI_EVENTOS_URL. */
  url?: string
  /** API key del SGI. Por defecto, process.env.SGI_EVENTOS_API_KEY. Sin url y api_key no envía nada. */
  api_key?: string
  /** Nombre de la aplicación que aparece en el evento. Por defecto 'backend'. */
  app?: string
  /** Tiempo límite de cada envío, en ms. Por defecto 3000. */
  timeout_ms?: number
  /** Ventana en la que un mismo error no se reenvía, en ms. Por defecto 60000. */
  ventana_dedupe_ms?: number
  /** Máximo de errores enviados por minuto. Por defecto 30. */
  max_errores_por_minuto?: number
  /** Incluir el stack (truncado a 2000 caracteres). Por defecto true. */
  incluir_stack?: boolean
  /** Logger para avisos del propio paquete. Por defecto console. */
  logger?: { warn: (...args: unknown[]) => void; error: (...args: unknown[]) => void }
  /** fetch a usar (útil para tests). Por defecto el fetch global. */
  fetch?: typeof fetch
}

export interface ContextoError {
  origen?: string
  metodo?: string
  ruta?: string
  status?: number
}

export interface ClienteSgi {
  evento(tipo: string, mensaje: string, datos?: Record<string, unknown>): Promise<boolean>
  reportarError(error: unknown, contexto?: ContextoError): Promise<boolean>
  middlewareErrores(): ErrorRequestHandler
  capturarErroresGlobales(opciones?: { salir_en_excepcion?: boolean }): void
  capturarConsoleError(): () => void
  busqueda(termino: string, total: number): Promise<boolean>
  inicioSesionGoogle(es_nuevo: boolean): Promise<boolean>
  precioComunitarioCargado(comercio: string, cargados: number, con_error: number): Promise<boolean>
  activo: boolean
}

export function crear(opciones?: OpcionesSgi): ClienteSgi


