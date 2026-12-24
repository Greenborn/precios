# Guía de Componentes Reutilizables - Formularios Administrativos

**⚠️ IMPORTANTE:** No realizar commits. El usuario se encarga de crear los commits con su propia firma.

**⚠️ IMPORTANTE:** Prohibido matar procesos (`kill`, `pkill`, `killall`, `xargs kill`, etc.) sin preguntar antes al usuario. En especial, nunca usar un patrón genérico (ej. `pkill -f "vite"`, `pkill -f node`) para bajar un proceso propio: puede matar procesos de otros proyectos que ya estaban corriendo. Si hay que terminar un proceso levantado en la sesión, matar el PID exacto devuelto al lanzarlo (o el job en foreground/background), nunca por patrón de nombre.

Esta guía documenta los componentes genéricos reutilizables para formularios administrativos en el sistema Greenborn.

## ProductSelector

Componente genérico para seleccionar productos con búsqueda remota y visualización del elemento seleccionado en un badge.

### Ubicación
`front/src/components/genericos/ProductSelector.vue`

### Características
- **Búsqueda remota**: Realiza búsquedas en el backend mediante una función configurable
- **Autocompletado**: Dropdown con resultados filtrados
- **Badge de visualización**: Muestra el producto seleccionado en un badge visual
- **Caching automático**: Cachea los productos seleccionados para visualización rápida
- **Totalmente reutilizable**: No está acoplado a ninguna entidad específica

### Uso en Formularios

#### Opción 1: Uso directo en componentes (recomendado para casos complejos)

```vue
<template>
  <ProductSelector
    :modelValue="productoId"
    :displayValue="nombreProducto"
    :search="buscar_productos"
    :optionLabel="'name'"
    :optionValue="'id'"
    label="Seleccionar producto"
    placeholder="Buscar producto..."
    @update:modelValue="productoId = $event"
    @item-selected="onProductoSeleccionado" />
</template>

<script setup>
async function buscar_productos(q) {
  const res = await fetch(`/api/productos?search=${q}`)
  return res.json()
}

function onProductoSeleccionado(producto) {
  console.log('Producto seleccionado:', producto)
}
</script>
```

#### Opción 2: Uso integrado en FormularioGenerico (recomendado para CRUD con tableEditor)

Configura el campo con `form_type: 'product-selector'` en tus campos de formulario:

```javascript
// En tu componente ABM (ej: AbmAliasProductos.vue)
function campos_form() {
  return [
    { 
      field: 'product_id', 
      headerName: 'Producto', 
      form_type: 'product-selector',  // <-- Usar 'product-selector'
      required: true,
      display_field: 'product_name',  // Campo que muestra el nombre
      autocomplete: {
        search: buscar_productos,      // Función de búsqueda
        label: 'name',                 // Campo a mostrar en dropdown
        optionValue: 'id',             // Campo a usar como valor
        placeholder: 'Buscar producto...',
      }
    },
    // ... otros campos
  ]
}

async function buscar_productos(q) {
  const res = await get_productos({ search: q, limit: 20 })
  return (res && res.stat && res.data?.rows) || []
}
```

### Props

| Prop | Tipo | Requerido | Descripción |
|------|------|-----------|-------------|
| `modelValue` | Any | No | Valor seleccionado (binding con v-model) |
| `displayValue` | String | No | Texto a mostrar en el input |
| `search` | Function | Sí | Función async que realiza la búsqueda remota |
| `optionLabel` | String | No | Campo del objeto que se muestra (default: 'name') |
| `optionValue` | String | No | Campo del objeto que se usa como valor (default: 'id') |
| `label` | String | No | Etiqueta del campo (default: 'Seleccionar producto') |
| `placeholder` | String | No | Texto placeholder (default: 'Buscar producto por nombre...') |
| `disabled` | Boolean | No | Deshabilita el componente |
| `selectedItem` | Object | No | Objeto del elemento seleccionado (para mostrar en badge) |
| `onSelect` | Function | No | Callback ejecutado después de seleccionar |

### Eventos

| Evento | Parámetro | Descripción |
|--------|-----------|-------------|
| `update:modelValue` | value | Se emite cuando cambia el valor seleccionado |
| `item-selected` | item | Se emite con el objeto completo cuando se selecciona un item |

### Integración con FormularioGenerico

El componente ProductSelector está totalmente integrado con `FormularioGenerico.vue`, que:
1. Detecta el `form_type: 'product-selector'`
2. Crea automáticamente un cache de productos seleccionados
3. Muestra el badge con el nombre del producto
4. Mantiene el binding con el modelo del formulario

### Ejemplos de Implementación

#### ABM de Alias de Productos (actual)
Ver: `front/src/components/admin/abmAliasProductos/AbmAliasProductos.vue`

Los campos están configurados para usar `form_type: 'product-selector'`, lo que automáticamente:
- Abre un dropdown con búsqueda de productos
- Muestra un badge con el nombre del producto seleccionado
- Cachea los productos para acceso rápido

#### Crear un nuevo ABM con selector de productos

1. Importa los helpers necesarios
2. Define la función de búsqueda de productos
3. Añade el campo con `form_type: 'product-selector'`

```javascript
import { get_productos } from '@/api/admin/productos'

async function buscar_productos(q) {
  const res = await get_productos({ search: q, limit: 20 })
  return (res && res.stat && res.data?.rows) || []
}

function campos_form() {
  return [
    {
      field: 'product_id',
      headerName: 'Producto',
      form_type: 'product-selector',
      required: true,
      display_field: 'product_name',
      autocomplete: {
        search: buscar_productos,
        label: 'name',
        optionValue: 'id',
      }
    },
    // ... otros campos
  ]
}
```

### Notas Importantes

- El cache se actualiza automáticamente cuando se selecciona un producto
- La búsqueda es **remota** y se ejecuta en el backend
- El componente respeta el estado `disabled` del campo
- Los badges se actualizan reactivamente cuando cambiar los productos seleccionados
- Compatible con todos los modos del FormularioGenerico (crear, editar)

### Mantenimiento

Si necesitas:
- **Cambiar el estilo del badge**: Modifica el archivo `ProductSelector.vue` en la sección `<style scoped>`
- **Añadir nuevas propiedades**: Actualiza el `defineProps` del componente
- **Modificar el comportamiento**: Cambia la lógica en las funciones `handleSelect` y watchers

---

*Última actualización: 2026-10-16*

## Norma para valores monetarios en tablas

Todo valor monetario que se muestre en una tabla (cualquier control de tabla: `DataTable`, `TableEditor`/CrudModulo, `<table>` propio) debe:

- Formatearse como moneda con `formatMoneda` de `front/src/helpers/formatter.js` (`$ 1.234,56`, dos decimales, es-AR, ARS).
- Alinearse a la derecha y usar fuente monoespaciada con la clase `.gb-money` (en la celda y en el encabezado de la columna).

Cómo aplicarlo según el control:

- `<table>` propio: `class="gb-money"` en la celda `td` y en el `th` de la columna.
- `DataTable`: columna con `money: true`.
- `TableEditor` / CrudModulo: el campo debe estar en `marcarMonetarios` / `CAMPOS_MONETARIOS` de `front/src/helpers/monetario.js`; en CrudModulo usar `crudHttpMonetario(crudHttp)` y en `TableEditor` puro, `valueFormatters: formateadoresMonetarios()`.

Si aparece un campo monetario nuevo, agregarlo a `CAMPOS_MONETARIOS`. No mostrar montos en tablas con `toFixed`, `toLocaleString` sin moneda ni sin alineación.

## Norma para porcentajes

Todo porcentaje de negocio que se muestre (variaciones, KPIs, tooltips, celdas de tabla) debe:

- Formatearse con `formatPorcentaje(valor, decimales = 2)` de `front/src/helpers/porcentaje.js`: dos decimales, es-AR, sufijo ` %` (`+3,25 %`, `-1,40 %`). Devuelve `''` si el valor no es numérico.
- Indicar signo explícito: `+` si es positivo y `-` si es negativo. Cero: sin signo y neutro.
- Teñirse según el signo con `claseSignoPorcentaje(valor)`: `gb-pct--pos` (verde), `gb-pct--neg` (rojo), `gb-pct--zero` (neutro, sin color) o `''` si no es numérico. Las clases están en `_utilities.scss` junto con `.gb-pct` (fuente monoespaciada, dígitos tabulares).
- En tablas, alinear a la derecha con `text-end` en la celda y en el encabezado.

Cómo aplicarlo:

- Celda o texto propio: `<td class="text-end gb-pct" :class="claseSignoPorcentaje(v)">{{ formatPorcentaje(v) }}</td>`.
- `StatCard`: `:value="formatPorcentaje(v)" :value-class="claseSignoPorcentaje(v)"` para el valor principal; para un delta numérico usar la prop `deltaPorcentaje`. El color del delta sale del signo real; `invertColors` lo invierte (p. ej. precios, donde subir es malo), pero el texto nunca invierte el signo.
- Gráficos: tooltips y ticks con `formatPorcentaje`. Los colores de barras se mantienen como estén definidos en cada gráfico.

No aplica a escalas de texto, anchos/CSS con `%`, progreso de jobs ni valores de layout. Los montos siguen la norma de valores monetarios.
