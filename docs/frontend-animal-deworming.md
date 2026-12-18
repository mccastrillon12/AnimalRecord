# Desparasitación en Flutter

Las rutas del animal requieren la sesión del tutor. Usar `animalId` y el `id` del registro que devuelve la API. El catálogo es público como los demás desplegables.

| Acción | Ruta |
| --- | --- |
| Tipos de producto | `GET /catalogs/deworming-product-types?type={type}` |
| Vigente y peso para el formulario | `GET /animals/{animalId}/deworming/current` |
| Historial | `GET /animals/{animalId}/deworming?limit=50&cursor={nextCursor}` |
| Ver certificado | `GET /animals/{animalId}/deworming/{recordId}` |
| Guardar | `POST /animals/{animalId}/deworming` |
| Editar | `PUT /animals/{animalId}/deworming/{recordId}` |
| Eliminar | `DELETE /animals/{animalId}/deworming/{recordId}?version={version}` |
| Ver etiqueta | `GET /animals/{animalId}/deworming/{recordId}/label/download-url` |

## Consultar

- **Vigente** devuelve `internal`, `external` y `mixed` con el último registro por fecha de aplicación de cada tipo. Una tarjeta vacía recibe `null`. Habilitar **Ver certificado** en las tarjetas con registro. `currentWeightKg` y `currentWeightLb` son el peso actual de Peso y pueden venir en `null`.
- **Historial** devuelve `{ items, nextCursor }`, de la aplicación más reciente a la más antigua. Omitir `cursor` en la primera página. Cargar más cuando `nextCursor` tenga valor. Después de guardar o editar, recargar Vigente y reiniciar el historial desde la primera página.
- **Certificado** muestra la aplicación por `id`. Usar `weightKg` y `weightLb` del registro como el peso de ese día. Ambos pueden llegar en `null` si se guardó sin peso. Para la cabecera, reutilizar la ficha del animal y la información del tutor disponible en el contexto vigente o histórico. Para mostrar la etiqueta, consultar su URL temporal cuando `hasLabel` sea `true`. La respuesta incluye `downloadUrl` y `expiresIn` en segundos.

## Crear o editar

Enviar fechas civiles `YYYY-MM-DD`. Mantener un valor de peso y su unidad de entrada para calcular el otro campo del formulario.

```json
{
  "appliedOn": "2026-12-08",
  "type": "INTERNAL",
  "brand": "Marca del producto",
  "dose": "Texto ingresado por el tutor",
  "weight": 15,
  "weightUnit": "LB",
  "manufacturer": null,
  "notes": null,
  "nextDoseDate": "2027-01-08",
  "reminderDays": [7, 1, 0]
}
```

- `type` acepta `INTERNAL`, `EXTERNAL` y `MIXED`. `brand` y `dose` son obligatorios. `dose` es texto libre y admite hasta 160 caracteres. Omitir el campo de veterinario.
- `nextDoseDate` es opcional y debe ser posterior a `appliedOn` si se informa. Enviar `reminderDays: []` con el interruptor apagado. Con el interruptor encendido, enviar una o varias opciones de `[7, 1, 0]` y la fecha. El backend procesa los avisos desde las 9 a. m. de Colombia en cada fecha programada.
- Con etiqueta, enviar `multipart/form-data` con un campo de texto `data` que contiene el JSON y un archivo `label` PNG o JPEG de hasta 1 MiB. Sin archivo, se puede enviar `application/json`.
- Al crear, generar un UUID y enviarlo en `Idempotency-Key`. Si se pierde la respuesta, reusar la clave y el mismo contenido, incluida la imagen. El alta responde `201` y la repetición `200` con el mismo `id`.
- Al editar, enviar todos los campos del formulario y la última `version` de la respuesta. Se conserva la imagen cuando se omiten tanto `label` como `removeLabel`. Enviar un archivo para reemplazarla o `removeLabel: true` para retirarla. Ante `409` por versión, recargar el certificado. Ocultar las acciones de edición cuando `readOnly` sea `true`.

### Plazo de edición y eliminación

Usa `canEdit` y `canDelete` del listado y del certificado. El servidor admite
el `PUT` hasta antes de cumplir 48 horas desde `createdAt` en UTC. Editar
actualiza `updatedAt` y `version`, y conserva `createdAt`. Al vencer el
plazo responde `409` con `message: "DEWORMING_EDIT_WINDOW_EXPIRED"`.

El tutor vigente puede eliminar incluso después del plazo. Envía la
`version` vigente en la consulta. Un borrado propio devuelve `204`, incluso
al repetirlo. Una versión desactualizada de un certificado vigente
devuelve `409`. Después de editar o eliminar, recarga el historial y
`/current`. El vigente de cada tipo se elige por `appliedOn`,
`createdAt` e `id` en orden descendente.

El certificado retirado y su etiqueta dejan de estar disponibles por
las rutas vigentes y se cancelan sus recordatorios pendientes. Las
mediciones de Peso se conservan. Los certificados de un período
histórico muestran `canEdit: false` y `canDelete: false`.
Las versiones de archivos en S3 siguen sujetas a la retención del bucket.

### Peso en el historial del animal

- Si hay un peso, envía `weight` como número mayor que cero y
  `weightUnit` como `KG` o `LB`, tanto en JSON como dentro de `data`
  si hay etiqueta. Con el peso vacío, omite los dos campos.
- El `POST` de Desparasitación registra la medición automáticamente con
  fecha `appliedOn` y origen `DEWORMING`. Reintentar con la misma
  `Idempotency-Key` conserva una sola medición. Un alta sin peso conserva
  el historial vigente.
- Después de guardar, refresca `GET /animals/{animalId}/weights` y la ficha
  si están en caché. Muestra el origen como «Desparasitación». El peso
  actual usa la medición más reciente por fecha, así que una aplicación
  anterior puede aparecer en el historial sin cambiar el peso actual.
- El `PUT` guarda los datos del certificado. Para corregir o eliminar la
  medición ya registrada, utiliza las acciones habituales del módulo Peso.

### Desplegable de tipo de producto

1. Consultar `GET /catalogs/deworming-product-types` con `?type=INTERNAL`, `?type=EXTERNAL` o `?type=MIXED`. La respuesta incluye las opciones activas como `{ id, type, code, name, sortOrder }` en orden de pantalla. Al omitir el filtro, devuelve las tres listas en una sola respuesta.
2. Mostrar `name` y usar `id` como valor del selector. «Tableta masticable» tiene un ID por tipo. Al cambiar entre Interna y Externa, limpiar la selección y cargar las opciones del tipo nuevo.
3. Enviar el UUID elegido en `productTypeId`, tanto en el JSON como en el campo `data` si hay etiqueta. El servidor devuelve `400` si el ID pertenece al otro tipo o no existe. En edición, si se cambia de tipo y el registro ya tenía un producto elegido, enviar el nuevo `productTypeId`.
4. Precargar el selector con `productTypeId` y mostrar `productTypeName` en el certificado. Las respuestas vigentes e históricas incluyen ambos campos. Para registros anteriores sin selección, ambos llegan como `null`. Si un cliente anterior edita el registro sin enviar `productTypeId` y conserva el tipo, el servidor conserva la selección guardada.

### Desparasitación mixta

- En **Vigente**, usa `mixed` para la tarjeta Mixta. Si llega `null`, el
  animal carece de registros mixtos vigentes. Al cambiar de tipo o
  eliminar, vuelve a consultar `/current` para actualizar las tres tarjetas.
- Carga `?type=MIXED` y usa el UUID devuelto para cada opción. El catálogo
  inicial muestra Tableta, Tableta masticable, Pipeta, Solución tópica y
  Solución inyectable. Si usas el catálogo sin filtro, filtra por
  `type == "MIXED"` y respeta `sortOrder`.
- Envía `type: "MIXED"` y el `productTypeId` de la opción elegida en
  `POST` o `PUT`. Si adjuntas etiqueta, los mismos campos van dentro de
  `data`. Para Solución tópica, `dose: "0,75 ml"` es texto válido. La
  unidad de peso se envía por separado en `weightUnit` cuando hay peso.
- El historial y los certificados vigentes e históricos devuelven
  `type: "MIXED"` y el producto. Usa `canEdit` y `canDelete` como en
  Interna y Externa.

## Transferencia y avisos

Tras aceptar un traspaso, el nuevo tutor consulta las rutas vigentes con el mismo `animalId` y los mismos IDs de registro. El histórico del tutor anterior se consulta con `GET /animal-ownership-history/{periodId}/deworming` y los mismos sufijos `/{recordId}` y `/{recordId}/label/download-url`. Las fichas históricas devuelven `readOnly: true`.

La campanita y el push emiten `ANIMAL_DEWORMING_REMINDER` con `animalId` y `dewormingRecordId`. Abrir el certificado vigente con esos IDs. En Android el push usa el canal de vacunación existente. Un aviso anterior al traspaso puede seguir en la campanita del tutor anterior. Si el certificado vigente ya no está disponible para esa cuenta, conservar el aviso y volver a la vista autorizada.
