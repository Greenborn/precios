import request from '../../helpers/requestAdmin'

// GET /busqueda_historica/buscar?q=&fecha=YYYY-MM-DD
export const buscar = (params) => request({ url: '/busqueda_historica/buscar', method: 'get', params })
