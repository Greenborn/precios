# Plan de implementación: notas de desarrollo (lote 15, versión 1.8.42)

Fecha: 2026-11-30
Alcance: notas 357 a 359 del sistema Precios (front `front/`, back `back/`).
Documentación relacionada: [Plan lote 14 (1.8.37)](PLAN_NOTAS_DESARROLLO_1_8_37.md) · [README general](../README.md) · [Back: arquitectura](../back/arquitectura.md) · [Back: endpoints](../back/endpoints.md) · [Back: definición técnica](../back/definicion_tecnica.md)

Estado: **BORRADOR. Pendiente de respuesta a las preguntas de la sección 4 antes de implementar.**

---

## 0. Reglas que aplican a todas las tareas

- **No commitear.** Sólo modificar archivos; el responsable hace los commits (ver `agents.md`).
- **No matar procesos** por patrón de nombre (regla global del usuario).
- **No tocar** `back/package.json` ni `back/package-lock.json` (ya tienen cambios sin commitear que no son de este lote).
- **Seguridad** (criterios del proyecto: [back arquitectura → Seguridad y Validación](../back/arquitectura.md), [back definición técnica → Seguridad](../back/definicion_tecnica.md)):
  - Validar entrada en back **y** front. Longitud máxima en alias (255 en `category_alias`, 1024 en `alias_productos`, criterio ya usado en `limpiar_alias`).
  - Consultas con knex parametrizado (`where`, `whereRaw` con `?`). Sin concatenar SQL.
  - Mensajes de error al usuario sin detalle interno (SQL, stack). Detalle sólo en `console.log` del back.
  - Endpoints nuevos de escritura: protegidos con `sso.requirePermission` y declarados en `back/middleware/Admin.js` (permisos `alias_categorias.editar|eliminar` y `alias.editar|eliminar`).
  - Operaciones masivas (renombrar con unión, eliminar alias completo) en **transacción**. Un error revierte todo.
- **Pruebas:** el back tiene scripts ad-hoc `back/test_*.js` (ej. `test_alias_canonico.js`, `test_authorization.js`) y el e2e Playwright tiene `e2e/tests/smoke.spec.js`. Cuando una tarea requiera casos de prueba, se delega a un subagente que los agregue o actualice con el mismo estilo.
- **Documentación:** endpoints nuevos o modificados en `documentacion/back/endpoints.md` con la estructura obligatoria (método y ruta, headers, parámetros, respuestas 200 y errores 400/401/403/404/409/500). Si cambia el modelo de datos, actualizar `definicion_tecnica.md`.
- **Permisos y rutas nuevas:** en el seed de RBAC los permisos nuevos no aplican hasta reiniciar el back o correr `seed_rbac` a mano (ver memoria del proyecto).
- **Versión:** no se modifica el número de versión (lo hace el script de deploy).
- **Revisión final:** un subagente de revisión recorre las notas 357–359 contra el código modificado y el checklist de la sección 5.

---

## 1. Mapa de notas a tareas

| Tarea | Nota | Archivos principales | Depende de |
|---|---|---|---|
| T1 Checkbox "Solo categorías sin alias" activado por defecto | 357 | `front/src/components/admin/abmAliasCategorias/AbmAliasCategorias.vue` (línea ~180, `solo_sin_alias = ref(false)`) | — |
| T2 Alias de categorías: filtro por nombre, selección única, eliminar y renombrar con unión | 358 | back: `back/routes/aliasCategorias.js`, `back/middleware/Admin.js`; front: `AbmAliasCategorias.vue`, nuevo modal de renombrar, `front/src/api/admin/aliasCategorias.js` | **P1–P4** |
| T3 Alias de productos con el mismo manejo que alias de categorías | 359 | back: `back/routes/alias_productos.js`, `back/middleware/Admin.js`; front: `front/src/components/admin/abmAliasProductos/AbmAliasProductos.vue`, `front/src/api/admin/aliasProductos.js` | **P5**, T2 (reutiliza el diseño) |
| T4 Pruebas y documentación | 357–359 | `back/test_*.js` o `e2e/tests/`, `documentacion/back/endpoints.md` | T1, T2, T3 |
| T5 Revisión final | 357–359 | todo lo modificado | T1–T4 |

### Grupos de ejecución

- **Grupo A (front, categorías):** T1. Es un cambio de una línea, lo puede hacer el mismo agente.
- **Grupo B (categorías, back + front):** T2. Back primero (endpoints), después front (columna 2 y modales).
- **Grupo C (productos):** T3. Empieza cuando T2 esté cerrada, porque reutiliza el mismo patrón de columna, filtro y modales.
- **Grupo D:** T4 (subagente de pruebas y docs) y T5 (subagente de revisión).

Grupo A y Grupo B pueden correr en paralelo (A sólo toca una línea de `AbmAliasCategorias.vue`; conviene hacerla antes de B para no pisarse, o hacerla dentro de B).

---

## 2. Análisis y diseño por nota (delegable)

### T1 · Checkbox por defecto (nota 357)
- **Situación:** `solo_sin_alias = ref(false)` en `AbmAliasCategorias.vue`. `onMounted` llama a `cargar_categorias()` que lee ese valor, así que al cambiar el default la primera carga ya usa `sin_alias=1`.
- **Propuesta:** `ref(true)`. No requiere cambios de back.
- **Criterio de aceptación:** al entrar a la pantalla el checkbox aparece tildado y la lista sólo muestra categorías sin alias. Destildarlo muestra todas.

### T2 · Alias de categorías (nota 358)

**Situación actual.** La columna 2 lista alias (`GET /agrupados/nombres`) y al hacer clic selecciona el alias y carga sus categorías en la columna 3. No hay filtro por nombre de alias, no hay acciones sobre el alias y no hay endpoints para eliminar ni renombrar a nivel alias.

**Diseño propuesto:**
- **Filtro:** un `InputText` fijo arriba de la lista de la columna 2, filtrado en cliente sobre `aliases` (la lista completa ya viene del back). Sin llamada nueva.
- **Selección única:** se mantiene `alias_sel` (ya es de a uno). Se agrega marca visual del activo (clase existente `alias-item--activo`).
- **Acciones:** con un alias seleccionado aparecen en el encabezado de la columna 2 los botones "Renombrar" y "Eliminar".
- **Eliminar alias:** modal de confirmación. Nuevo endpoint `DELETE /agrupados/alias` con body `{ alias }`:
  - Borra todas las filas de `category_alias` con ese alias y sus filas de `alias_categoria_padre` (como hijo; como padre, los hijos pasan a raíz).
  - Si alguna fila está en `indices_precios.category_alias_id` (FK), responde **409** con mensaje claro. Ver pregunta P3.
- **Renombrar alias:** modal con input. Nuevo endpoint `PUT /agrupados/alias/renombrar` con body `{ alias, nuevo }`:
  - Valida con `limpiar_alias` (longitud 255, sin saltos de línea).
  - Si `nuevo` no existe (case-insensitive): `UPDATE category_alias SET alias = nuevo WHERE alias = actual` y actualiza `alias_categoria_padre` (campos `alias` y `padre`).
  - Si `nuevo` **ya existe** (case-insensitive, distinto de `actual`): el back responde **409** con `{ code: 'ALIAS_EXISTE', existente }` y el front pregunta "¿Querés unir con el alias existente?". Si el usuario confirma, se llama al mismo endpoint con `{ alias, nuevo, unir: true }`:
    - Las categorías del alias origen que ya están en el destino se descartan (la pareja `(category_id, alias)` es única).
    - Las filas de `indices_precios` que apuntan al origen se reasignan a la fila del destino de la misma categoría (ver P3).
    - Se borran las filas origen y se mueven los hijos del origen al destino en `alias_categoria_padre`. Todo en una transacción.
- **Interacción con la columna 3 y 4:** tras eliminar o renombrar, se recarga la columna 2, se limpia o re-selecciona la 3, y se recarga el árbol (columna 4).

### T3 · Alias de productos (nota 359)

**Situación actual.** Es un `VteTableEditor` (tabla con CRUD por fila, id compuesto `alias||product_id`). Cada fila es un par (alias, producto). No tiene el manejo por alias que tiene categorías.

**Interpretación propuesta (confirmar en P5):** replicar en productos el mismo modelo de UX que categorías: lista de alias con filtro, selección única, eliminar y renombrar con pregunta de unión. Un alias agrupa sus productos.

**Diseño propuesto:**
- Mantener el `VteTableEditor` como vista de productos del alias seleccionado, o reemplazarlo por dos columnas (alias y productos). Depende de P5.
- Nuevos endpoints en `back/routes/alias_productos.js`:
  - `GET /agrupados/nombres`: alias distintos con cantidad de productos.
  - `DELETE /agrupados/alias { alias }`: borra todas las filas del alias. Regenera diccionarios (`regenerar_diccionarios`, como hoy en cada mutación).
  - `PUT /agrupados/alias/renombrar { alias, nuevo, unir? }`: misma lógica que T2. Al unir, los pares `(nuevo, product_id)` que ya existen se descartan para no violar `alias_productos_alias_product_unique`.
- Validación case-insensitive, igual que hoy en `validar_payload`.
- Revisar el encabezado de la página (nota 359 apunta a `gb-page-header__row`): ahí irían las acciones si se usa la misma disposición que categorías (P6).

### T4 · Pruebas y documentación
- Subagente: agregar casos a `back/test_alias_*.js` (o nuevo `back/test_alias_agrupados.js`) para: filtro, eliminar con y sin uso en índices, renombrar simple, renombrar con unión, unión con pares duplicados, permisos 403 sin permiso, longitud máxima.
- Subagente: actualizar `documentacion/back/endpoints.md` con los 4 endpoints nuevos (categorías: 2; productos: 2 más el `GET /agrupados/nombres`).
- Verificación en navegador: Firefox 153 y Chrome, escritorio 1920x919.

### T5 · Revisión final
- Subagente de revisión recorre las notas 357–359 y verifica: checkbox tildado al entrar; filtro funcional; sólo un alias seleccionado; eliminar pide confirmación y respeta el 409; renombrar a nombre existente pregunta unión; unión no deja duplicados ni índices huérfanos; productos se comporta igual que categorías; permisos en `middleware/Admin.js`; sin SQL concatenado; mensajes de error sin detalle interno.

---

## 3. Riesgos

- **Índices de precios (FK):** `indices_precios.category_alias_id` referencia `category_alias.id`. Eliminar o unir sin reasignar rompe la integridad. Es el punto de mayor riesgo.
- **Árbol de alias:** `alias_categoria_padre` tiene FK sobre `alias`. Renombrar debe actualizar `alias` y `padre` juntos, o el árbol queda inconsistente.
- **Unicidad en productos:** unir alias de productos puede chocar con el índice único `(alias, product_id)`. Hay que descartar duplicados antes de mover.
- **Diccionarios en memoria:** alias de productos regenera diccionarios tras cada mutación. Los endpoints nuevos deben hacer lo mismo.

---

## 4. Preguntas pendientes (bloquean la implementación)

- **P1 (nota 357):** ¿el checkbox debe volver a tildarse por defecto cada vez que se entra a la pantalla, o sólo en la carga inicial de la sesión?
- **P2 (nota 358):** ¿"seleccionarse de a uno" significa sólo selección única para ver sus categorías (como hoy), o también que las acciones Eliminar y Renombrar se habilitan sólo con un alias seleccionado? Propongo lo segundo.
- **P3 (nota 358, índices):** si un alias usado por un índice de precios se elimina o se une, ¿preferís (a) bloquear con mensaje y no permitir la operación, o (b) reasignar los índices al alias destino y continuar? Propongo (a) para eliminar y (b) para unir.
- **P4 (nota 358, unión):** al unir, ¿quién gana cuando ambos alias tienen la misma categoría? Propongo conservar el destino (el nombre que el usuario escribió) y descartar la fila duplicada del origen.
- **P5 (nota 359):** "el manejo debe ser igual al de categorías": ¿querés que la pantalla de productos cambie a dos columnas (alias + productos del alias) como categorías, o que se mantenga la tabla actual y sólo se agreguen filtro, selección única, eliminar y renombrar con unión? Propongo mantener la tabla y agregar esas acciones.
- **P6 (nota 359, encabezado):** la nota señala el encabezado de la página. ¿Las acciones (Renombrar, Eliminar) deben ir en el encabezado de la página o dentro de la columna de alias, como en categorías? Propongo dentro de la columna.
- **P7 (permisos):** ¿Renombrar y Eliminar usan los permisos `editar` y `eliminar` ya existentes (`alias_categorias.*` y `alias.*`)? Propongo sí, sin permisos nuevos.

---

## 5. Checklist de revisión final

- [ ] Checkbox "Solo categorías sin alias" tildado por defecto (357).
- [ ] Filtro de alias por nombre en columna 2 (358).
- [ ] Sólo un alias seleccionado a la vez; acciones habilitadas con selección (358).
- [ ] Eliminar alias con confirmación; 409 si está en uso por un índice (358).
- [ ] Renombrar a nombre existente pregunta si unir; la unión no deja duplicados ni índices huérfanos ni hijos sin padre (358).
- [ ] Alias de productos con el mismo manejo que categorías (359).
- [ ] Endpoints con permisos declarados en `middleware/Admin.js`; transacciones en operaciones masivas.
- [ ] Validación de longitud en front y back; knex parametrizado.
- [ ] Errores sin detalle interno al usuario.
- [ ] Pruebas agregadas o actualizadas; `endpoints.md` actualizado.
- [ ] Sin commits; `back/package.json` y `package-lock.json` sin tocar.
