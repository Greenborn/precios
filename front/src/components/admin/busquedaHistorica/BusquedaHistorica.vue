<template>
  <AbmShell subtitle="Busca productos en la base histórica con el precio vigente a una fecha de corte (último precio registrado hasta ese día).">
    <form class="row g-2 align-items-end mb-3" @submit.prevent="buscar_ahora">
      <div class="col-12 col-md-3">
        <label class="form-label" for="bh-fecha">Fecha de corte</label>
        <input id="bh-fecha" v-model="fecha" type="date" class="form-control" required />
      </div>
      <div class="col-12 col-md-6">
        <label class="form-label" for="bh-q">Término de búsqueda</label>
        <input id="bh-q" v-model="q" type="text" class="form-control" minlength="2" placeholder="Ej: azúcar" required />
      </div>
      <div class="col-12 col-md-3">
        <button type="submit" class="btn btn-primary w-100" :disabled="cargando || q.trim().length < 2">
          <i class="bi bi-search"></i> {{ cargando ? 'Buscando…' : 'Buscar' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="text-danger">{{ error }}</p>

    <template v-if="resultado">
      <p class="small text-muted mb-2">
        {{ resultado.total }} registro(s) para «{{ resultado.q }}» al {{ fecha_legible }}.
        <span v-if="resultado.truncado" class="text-warning">Se muestran los primeros {{ resultado.tope }}; afiná el término.</span>
      </p>
      <div class="table-responsive">
        <table class="table table-sm table-striped align-middle">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Local</th>
              <th>Ciudad</th>
              <th class="text-end">Precio vigente</th>
              <th>Fecha del registro</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in resultado.rows" :key="f.product_id + '-' + f.branch_id">
              <td>{{ f.producto }}</td>
              <td>{{ f.local || `Local ${f.branch_id}` }}</td>
              <td>{{ f.ciudad || '' }}</td>
              <td class="text-end">{{ formato_precio(f.precio) }}</td>
              <td>{{ formato_fecha(f.fecha_registro) }}</td>
            </tr>
            <tr v-if="!resultado.rows.length">
              <td colspan="6" class="text-center text-muted">Sin coincidencias.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </AbmShell>
</template>

<script setup>
  import { ref, computed } from 'vue'
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { buscar } from '@/api/admin/busquedaHistorica'

  const hoy = new Date().toISOString().slice(0, 10)
  const fecha = ref(hoy)
  const q = ref('')
  const cargando = ref(false)
  const error = ref('')
  const resultado = ref(null)

  const fecha_legible = computed(() => {
    const [a, m, d] = fecha.value.split('-')
    return a ? `${d}/${m}/${a}` : ''
  })

  function formato_precio(v) {
    const n = Number(v)
    return isNaN(n) ? '' : n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  function formato_fecha(v) {
    if (!v) return ''
    const d = new Date(v)
    return isNaN(d.getTime()) ? String(v) : d.toLocaleString('es-AR')
  }

  async function buscar_ahora() {
    error.value = ''
    cargando.value = true
    try {
      const r = await buscar({ q: q.value.trim(), fecha: fecha.value })
      if (!r?.stat) {
        resultado.value = null
        error.value = r?.text || 'Error en la búsqueda'
        return
      }
      resultado.value = r.data
    } catch (e) {
      error.value = e?.message || 'Error en la búsqueda'
    } finally {
      cargando.value = false
    }
  }
</script>
