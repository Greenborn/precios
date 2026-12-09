<template>
  <AbmShell title="Mi cuenta" subtitle="Datos personales y contraseña de acceso." icon="bi-person-gear" :fill="false" :flush="false">
    <div class="cuenta-form">
      <FormularioGenerico ref="ref_formulario" :parametros="config_formulario"></FormularioGenerico>
    </div>
  </AbmShell>
</template>

<script setup>
  import AbmShell from '@/components/admin/shared/AbmShell.vue'
  import { ref, onMounted } from 'vue';
  import  FormularioGenerico  from '@/components/genericos/FormularioGenerico'
  import { guardarConfigCompleto } from '@/api/admin/userAdmin'
  import { getUserInfo } from '@/utils/auth'
  import { AppStore } from '@/stores/app'
  import { escapar_html } from '@/utils/html'

  const storeApp = AppStore()

  const formulario_config = ref({
    'id': '',
    'name': '',
    'apellido': '',
    'email': '',
    'pass': '********',
    'pass_repeat': '********',
  })

  const ref_formulario = ref(null)

  const campos_form_config = ref([
    { field: 'id',          visible_form: false },
    { field: 'name',        headerName: 'Nombre', required: true, form_min_max: [2, 64]  },
    { field: 'apellido',    headerName: 'Apellido', form_min_max: [2, 128] },
    { field: "email",       headerName: "Email",  required: true, form_min_max: [2, 255] },
    { field: "pass",        headerName: "Contraseña", required: true,  form_min_max: [2, 128], form_type: 'password' },
    { field: "pass_repeat", headerName: 'Repetir contraseña', required: true, form_type: 'password'  },
  ])

  const config_formulario = ref({
    "onSubmit": guardarConfigCompleto, 
    "guardado": configuracion_guardada, 
    "modelo": formulario_config.value,
    "campos": campos_form_config.value,
    "buttons": { 'cancel': { 'visible':false } },
  })

  async function configuracion_guardada( resp ){
    storeApp.mostrar_alerta(escapar_html(resp.text), 'success')
    let user_info = await getUserInfo('admin')
    if (user_info){
      storeApp.userInfo = user_info.data
      actualizar_modelo()
    }
  }

  function actualizar_modelo(){
    formulario_config.value.name     = storeApp.userInfo.name
    formulario_config.value.apellido = storeApp.userInfo.apellido || ''
    formulario_config.value.email    = storeApp.userInfo.email
    formulario_config.value.id       = storeApp.userInfo.id
    ref_formulario.value.actualizar_modelo()
  }

  onMounted(async ()=>{
    actualizar_modelo()
  })
</script>

<style scoped>
.cuenta-form { max-width: 560px; }
</style>