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
| Ver etiqueta | `GET /animals/{animalId}/deworming/{recordId}/label/download-url` |

## Consultar

- **Vigente** devuelve `internal` y `external` con el último registro por fecha de aplicación de cada tipo. Una tarjeta vacía recibe `null`. Habilitar **Ver certificado** en las tarjetas con registro. `currentWeightKg` y `currentWeightLb` son el peso actual de Peso y pueden venir en `null`.
- **Historial** devuelve `{ items, nextCursor }`, de la aplicación más reciente a la más antigua. Omitir `cursor` en la primera página. Cargar más cuando `nextCursor` tenga valor. Después de guardar o editar, recargar Vigente y reiniciar el historial desde la primera página.
- **Certificado** muestra la aplicación por `id`. Usar `weightKg` y `weightLb` del registro como el peso de ese día. Para la cabecera, reutilizar la ficha del animal y la información del tutor disponible en el contexto vigente o histórico. Para mostrar la etiqueta, consultar su URL temporal cuando `hasLabel` sea `true`. La respuesta incluye `downloadUrl` y `expiresIn` en segundos.

## Crear o editar

Enviar fechas civiles `YYYY-MM-DD`. Mantener un valor de peso y su unidad de entrada para calcular el otro campo del formulario. Guardar el valor que se ingresó junto a `weightUnit` (`KG` o `LB`). Este peso pertenece al certificado.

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

- `type` acepta `INTERNAL` o `EXTERNAL`. `brand`, `dose` y el peso son obligatorios. `dose` es texto libre y admite hasta 160 caracteres. Omitir el campo de veterinario.
- `nextDoseDate` es opcional y debe ser posterior a `appliedOn` si se informa. Enviar `reminderDays: []` con el interruptor apagado. Con el interruptor encendido, enviar una o varias opciones de `[7, 1, 0]` y la fecha. El backend procesa los avisos desde las 9 a. m. de Colombia en cada fecha programada.
- Con etiqueta, enviar `multipart/form-data` con un campo de texto `data` que contiene el JSON y un archivo `label` PNG o JPEG de hasta 1 MiB. Sin archivo, se puede enviar `application/json`.
- Al crear, generar un UUID y enviarlo en `Idempotency-Key`. Si se pierde la respuesta, reusar la clave y el mismo contenido, incluida la imagen. El alta responde `201` y la repetición `200` con el mismo `id`.
- Al editar, enviar todos los campos del formulario y la última `version` de la respuesta. Se conserva la imagen cuando se omiten tanto `label` como `removeLabel`. Enviar un archivo para reemplazarla o `removeLabel: true` para retirarla. Ante `409` por versión, recargar el certificado. Ocultar las acciones de edición cuando `readOnly` sea `true`.

### Desplegable de tipo de producto

1. Consultar `GET /catalogs/deworming-product-types?type=INTERNAL` para Interna o `?type=EXTERNAL` para Externa. La respuesta es una lista de `{ id, type, code, name, sortOrder }` en orden de pantalla. Al omitir el filtro, devuelve ambas listas en una sola respuesta.
2. Mostrar `name` y usar `id` como valor del selector. «Tableta masticable» tiene un ID por tipo. Al cambiar entre Interna y Externa, limpiar la selección y cargar las opciones del tipo nuevo.
3. Enviar el UUID elegido en `productTypeId`, tanto en el JSON como en el campo `data` si hay etiqueta. El servidor devuelve `400` si el ID pertenece al otro tipo o no existe. En edición, si se cambia de tipo y el registro ya tenía un producto elegido, enviar el nuevo `productTypeId`.
4. Precargar el selector con `productTypeId` y mostrar `productTypeName` en el certificado. Las respuestas vigentes e históricas incluyen ambos campos. Para registros anteriores sin selección, ambos llegan como `null`. Si un cliente anterior edita el registro sin enviar `productTypeId` y conserva el tipo, el servidor conserva la selección guardada.

## Transferencia y avisos

Tras aceptar un traspaso, el nuevo tutor consulta las rutas vigentes con el mismo `animalId` y los mismos IDs de registro. El histórico del tutor anterior se consulta con `GET /animal-ownership-history/{periodId}/deworming` y los mismos sufijos `/{recordId}` y `/{recordId}/label/download-url`. Las fichas históricas devuelven `readOnly: true`.

La campanita y el push emiten `ANIMAL_DEWORMING_REMINDER` con `animalId` y `dewormingRecordId`. Abrir el certificado vigente con esos IDs. En Android el push usa el canal de vacunación existente. Un aviso anterior al traspaso puede seguir en la campanita del tutor anterior. Si el certificado vigente ya no está disponible para esa cuenta, conservar el aviso y volver a la vista autorizada.
