<template>
    <PublicTopBar @agregar_evnt="agregar"/>

    <main class="pub-main" id="form_carga-cnt">
      <div class="pub-container pub-container--md">
        <PageHeader title="Carga colaborativa de precios" icon="bi-cloud-upload"
                    subtitle="Los precios se publican inmediatamente en el buscador, asociados a tu usuario."
                    :breadcrumbs="[{ label: 'Inicio', to: '/' }, { label: 'Carga de precios' }]" />

        <ol class="pub-steps" aria-label="Pasos">
            <li :class="datos_formulario.comercio.trim() ? 'is-done' : 'is-active'">Comercio y fecha</li>
            <li :class="cantValidos ? 'is-done' : (datos_formulario.comercio.trim() ? 'is-active' : '')">Productos</li>
            <li :class="datos_formulario.comercio.trim() && cantValidos ? 'is-active' : ''">Enviar</li>
        </ol>

        <div v-if="mensajeExito" class="alert alert-success d-flex align-items-center gap-2" role="status">
            <Icon name="bi-check-circle-fill" /> <span class="flex-grow-1">{{ mensajeExito }}</span>
            <button type="button" class="btn-close" aria-label="Cerrar" @click="mensajeExito = ''"></button>
        </div>

        <div class="alert alert-info d-flex align-items-center gap-2 py-2" role="note" v-if="nombre_completo">
            <Icon name="bi-person-check" />
            <span>Cargando como: <b>{{ nombre_completo }}</b> <span class="gb-text-muted">({{ storeApp.userInfo?.email }})</span></span>
        </div>

        <form @submit.prevent="enviar()" novalidate>
            <Card title="1. Comercio y fecha" icon="bi-shop" class="mb-4">
                <div class="row g-3">
                    <div class="col-12 col-md-7">
                        <label for="name_enterprise" class="form-label fw-semibold">Nombre del comercio <span class="text-danger" aria-hidden="true">*</span></label>
                        <InputSugerencias v-model="datos_formulario.comercio" :buscar="buscar_comercios" id="name_enterprise" aria-describedby="nameEnterpriseHelp" placeholder="Supermercado ..." required
                                          :class="{ 'is-invalid': errores.comercio }" :aria-invalid="errores.comercio ? 'true' : 'false'"
                                          @update:modelValue="delete errores.comercio" />
                        <div v-if="errores.comercio" class="invalid-feedback d-block">{{ errores.comercio }}</div>
                        <small id="nameEnterpriseHelp" class="form-text gb-text-muted">Si el comercio no existe se creará automáticamente</small>
                    </div>
                    <div class="col-12 col-md-5">
                        <label for="fecha_carga" class="form-label fw-semibold">Fecha</label>
                        <input type="date" class="form-control" v-model="datos_formulario.fecha" id="fecha_carga" :max="dia_desde_hoy(1)" aria-describedby="fechaHelp"
                               :class="{ 'is-invalid': errores.fecha }" :aria-invalid="errores.fecha ? 'true' : 'false'"
                               @input="delete errores.fecha">
                        <div v-if="errores.fecha" class="invalid-feedback d-block">{{ errores.fecha }}</div>
                        <small id="fechaHelp" class="form-text gb-text-muted">Solo las fechas de hoy y ayer se muestran en el buscador</small>
                    </div>
                    <div class="col-12">
                        <label for="address_enterprise" class="form-label fw-semibold">Dirección del comercio <span class="fw-normal gb-text-muted">(optativa)</span></label>
                        <InputSugerencias v-model="datos_formulario.direccion" :buscar="buscar_direcciones" id="address_enterprise" maxlength="200" placeholder="Calle y número" :min="0"
                                          :class="{ 'is-invalid': errores.direccion }" :aria-invalid="errores.direccion ? 'true' : 'false'"
                                          @update:modelValue="delete errores.direccion" />
                        <div v-if="errores.direccion" class="invalid-feedback d-block">{{ errores.direccion }}</div>
                    </div>
                </div>
            </Card>

            <Card icon="bi-basket" class="mb-4">
                <template #header>
                    <div class="d-flex align-items-center justify-content-between w-100 gap-2">
                        <h2 class="fs-6 mb-0 d-flex align-items-center gap-2"><Icon name="bi-basket" /> 2. Productos
                            <Badge size="sm" tone="primary" :label="cantValidos + ' / ' + datos_formulario.productos.length + ' completos'" />
                        </h2>
                        <Button size="sm" variant="outline" icon="bi-plus-lg" label="Agregar producto" @click="agregar()" />
                    </div>
                </template>

                <div v-if="errores.productos" class="invalid-feedback d-block mb-2">{{ errores.productos }}</div>

                <EmptyState v-if="!datos_formulario.productos.length" size="sm" icon="bi-basket" title="Sin productos"
                            description="Agregá al menos un producto con nombre y precio." />

                <div v-for="(product, index) in datos_formulario.productos" :key="index" class="producto-row">
                    <span class="producto-row__num gb-num" aria-hidden="true">{{ index + 1 }}</span>
                    <div class="row g-2 flex-grow-1">
                        <div class="col-12 col-sm-6 col-lg-4">
                            <label :for="'product_name' + index" class="form-label small mb-1">Producto</label>
                            <input type="text" class="form-control" :id="'product_name' + index" v-model="product.nombre" placeholder="Arroz"
                                   :class="{ 'is-invalid': errores_filas[index]?.nombre }" :aria-invalid="errores_filas[index]?.nombre ? 'true' : 'false'"
                                   @input="limpiar_error_fila(index, 'nombre')">
                            <div v-if="errores_filas[index]?.nombre" class="invalid-feedback d-block">{{ errores_filas[index].nombre }}</div>
                        </div>
                        <div class="col-6 col-sm-6 col-lg-3">
                            <label :for="'product_vendor' + index" class="form-label small mb-1">Marca</label>
                            <input type="text" class="form-control" :id="'product_vendor' + index" v-model="product.marca" placeholder="Marolio">
                        </div>
                        <div class="col-6 col-sm-6 col-lg-2">
                            <label :for="'product_size' + index" class="form-label small mb-1">Presentación</label>
                            <input type="text" class="form-control" :id="'product_size' + index" v-model="product.presentacion" placeholder="1Kg">
                        </div>
                        <div class="col-12 col-sm-6 col-lg-3">
                            <label :for="'product_price' + index" class="form-label small mb-1">Precio</label>
                            <GbMoneyInput :id="'product_price' + index" v-model="product.precio" placeholder="1.000" ariaLabel="Precio" :maxEnteros="8"
                                          class="gb-num" :class="{ 'is-invalid': errores_filas[index]?.precio }"
                                          @input="limpiar_error_fila(index, 'precio')" />
                            <div v-if="errores_filas[index]?.precio" class="invalid-feedback d-block">{{ errores_filas[index].precio }}</div>
                        </div>
                    </div>
                    <Button variant="ghost" severity="danger" icon="bi-trash" :ariaLabel="'Quitar producto ' + (index + 1)" @click="quitar(index)" />
                </div>
            </Card>

            <div class="d-flex flex-wrap justify-content-end gap-2">
                <Button variant="outline" icon="bi-plus-lg" label="Agregar otro" @click="agregar()" />
                <Button type="submit" icon="bi-send" label="Enviar precios" :loading="enviando" />
            </div>
        </form>
      </div>
    </main>
    <PublicFooter />
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import PublicTopBar from "../components/publico/PublicTopBar.vue";
import PublicFooter from "../components/publico/PublicFooter.vue";
import { GbMoneyInput } from "@greenborn/vue-greenborn-money-input";
import "@greenborn/vue-greenborn-money-input/style.css";
import InputSugerencias from "../components/genericos/InputSugerencias.vue";
import { cargar_precios_formulario, sugerencias_comercios, sugerencias_direcciones } from '../api/public/publicEndpoints'
import { getToken, getUserInfo, setUserInfo } from '../utils/auth'
import { validar_precio } from '../utils/precio'
import { dia_desde_hoy, es_fecha_futura, MENSAJE_FECHA_FUTURA } from '../utils/fecha'

import { AppStore } from "../stores/app"
import { escapar_html } from '@/utils/html'
const storeApp = AppStore()
const router = useRouter()

const datos_formulario = ref({
    "comercio":"",
    "direccion":"",
    "fecha": dia_desde_hoy(),
    "productos": [
        { nombre: "", marca: "", presentacion: "", precio: null }
    ]
})

// ---- Autocompletado ----
const buscar_comercios = async (q) => (await sugerencias_comercios(q))?.items
const buscar_direcciones = async (q) => (await sugerencias_direcciones(q, datos_formulario.value.comercio.trim()))?.items

// ---- UI ----
const enviando = ref(false)
const mensajeExito = ref('')
const cantValidos = computed(() => datos_formulario.value.productos.filter(p => p.nombre.trim() && validar_precio(p.precio).ok).length)

// Errores generales: { comercio?, fecha?, direccion?, productos? }
// Errores por fila: índice -> { nombre?, precio? }. Cada uno se limpia al editar su campo.
const errores = ref({})
const errores_filas = ref({})
const fila_vacia = (p) => ['nombre', 'marca', 'presentacion', 'precio'].every(c => !String(p[c] ?? '').trim())
function validar_filas(){
    const por_fila = {}
    datos_formulario.value.productos.forEach((p, i) => {
        if (fila_vacia(p)) return
        const e = {}
        if (!p.nombre.trim()) e.nombre = 'El nombre del artículo es obligatorio'
        const precio = validar_precio(p.precio)
        if (!precio.ok) e.precio = precio.mensaje
        if (e.nombre || e.precio) por_fila[i] = e
    })
    return por_fila
}
function limpiar_error_fila(i, campo){
    delete errores_filas.value[i]?.[campo]
    delete errores.value.productos
}

function validar_formulario(){
    const { comercio, fecha, productos } = datos_formulario.value
    errores.value = {}
    errores_filas.value = validar_filas()
    if (!comercio.trim()) errores.value.comercio = 'Debe indicar el nombre del comercio'
    if (es_fecha_futura(fecha)) errores.value.fecha = MENSAJE_FECHA_FUTURA
    if (productos.every(fila_vacia)){
        errores.value.productos = 'Debe cargar al menos un producto con nombre y precio'
        // Se marcan los campos obligatorios de la primera fila
        if (productos.length)
            errores_filas.value[0] = { nombre: 'El nombre del artículo es obligatorio', precio: validar_precio(productos[0].precio).mensaje }
    }
}

// Un único mensaje con todos los errores marcados en el formulario
function mostrar_errores(){
    const mensajes = Object.values(errores.value)
    for (const [i, e] of Object.entries(errores_filas.value))
        mensajes.push(...Object.values(e).map(m => `Fila ${Number(i) + 1}: ${m}`))
    if (!mensajes.length) return false
    storeApp.mostrar_alerta(`Revisá los siguientes errores:<ul>${mensajes.map(m => `<li>${escapar_html(m)}</li>`).join('')}</ul>`, 'error')
    return true
}

const nombre_completo = computed(() => {
    const u = storeApp.userInfo
    if (!u) return ''
    return [u.name, u.apellido].filter(Boolean).join(' ')
})

// Si se llega directo por URL con token (sin pasar por /admin), se restaura la
// sesión para mostrar nombre y apellido del usuario que está cargando
onMounted(async () => {
    if (!storeApp.userInfo && getToken()){
        const userInfo = await getUserInfo('admin')
        if (userInfo && userInfo.stat){
            setUserInfo('admin', storeApp, userInfo.data, router, getToken())
        }
    }
})

function agregar(){
    datos_formulario.value.productos.push({
        nombre: "", marca: "", presentacion: "", precio: null
    })
}

function quitar(index){
    datos_formulario.value.productos.splice(index, 1)
    errores_filas.value = {}
    delete errores.value.productos
}

async function enviar(){
    validar_formulario()
    if (mostrar_errores()) return

    // origen[k] = posición en el formulario de la fila k enviada
    const origen = datos_formulario.value.productos.map((_, i) => i)
        .filter(i => !fila_vacia(datos_formulario.value.productos[i]))
    const productos_validos = origen.map(i => {
        const p = datos_formulario.value.productos[i]
        return { ...p, precio: validar_precio(p.precio).precio }
    })
    storeApp.loading = true
    enviando.value = true
    mensajeExito.value = ''
    let res = await cargar_precios_formulario({
        comercio: datos_formulario.value.comercio.trim(),
        direccion: datos_formulario.value.direccion.trim(),
        fecha: datos_formulario.value.fecha,
        productos: productos_validos
    })

    storeApp.loading = false
    enviando.value = false
    if (res && res.stat){
        let mensaje = "¡Gracias por colaborar!"
        if (res.items?.cargados != undefined)
            mensaje = `¡Gracias por colaborar! Se cargaron ${res.items.cargados} precio(s)`
        if (res.items?.con_error > 0)
            mensaje += ` (${res.items.con_error} con error)`

        datos_formulario.value = {
            "comercio":"",
            "direccion":"",
            "fecha": dia_desde_hoy(),
            "productos": [
                { nombre: "", marca: "", presentacion: "", precio: null }
            ]
        }
        mensajeExito.value = mensaje
        storeApp.mostrar_alerta(mensaje, { tipo: res.items?.con_error > 0 ? 'warning' : 'success', titulo: 'Carga exitosa' })
    } else {
        for (const e of (Array.isArray(res?.errores) ? res.errores : [])){
            if (!e.fila){
                errores.value[e.campo] = e.mensaje
                continue
            }
            const i = origen[e.fila - 1]
            errores_filas.value[i] = { ...errores_filas.value[i], [e.campo]: e.mensaje }
        }
        if (!mostrar_errores())
            storeApp.mostrar_alerta(escapar_html((typeof res?.error === 'string' && res.error) || res?.text || "Ocurrió un error al guardar los datos"), 'error')
    }
}
</script>

<style scoped>
.is-invalid :deep(.gb-money-input__campo) { border-color: var(--bs-form-invalid-border-color, #dc3545); }
.producto-row { display: flex; align-items: flex-end; gap: var(--gb-space-3); padding: var(--gb-space-3) 0; border-bottom: 1px solid var(--gb-border); }
.producto-row:last-child { border-bottom: 0; }
.producto-row__num { flex: none; width: 1.75rem; height: 1.75rem; border-radius: 50%; display: grid; place-items: center;
  background: var(--gb-surface-2); color: var(--gb-text-muted); font-size: .8125rem; font-weight: 600; margin-bottom: .4rem; }
@media (max-width: 575.98px) { .producto-row__num { display: none; } }
</style>
