# Flutter · Historial de peso

Este contrato corresponde a la primera entrega. Usa el Bearer del tutor actual y el UUID del animal en `/animals/{animalId}/weights`.

| Acción | Petición |
| --- | --- |
| Consultar historial o rango de la gráfica | `GET /animals/{animalId}/weights?from=2026-11-01&to=2026-12-01` |
| Registrar | `POST /animals/{animalId}/weights` con `Idempotency-Key` UUID |
| Editar | `PUT /animals/{animalId}/weights/{weightId}` |
| Eliminar | `DELETE /animals/{animalId}/weights/{weightId}?version=1` |

Envía `{ "date": "2026-11-25", "weight": 12.5, "unit": "KG" }` al registrar o editar. `unit` admite `KG` y `LB`. Al editar agrega la `version` del registro. Las fechas son civiles `YYYY-MM-DD` y el límite para registrar es hoy en `America/Bogota`. Al cambiar kg o lb en el formulario, recalcula el otro campo y envía el valor y la unidad que el usuario editó. Usa la misma clave al reintentar el alta.

La lectura devuelve `{ animalId, currentWeightKg, items, nextCursor? }`. Cada registro incluye `id`, `date`, `weightKg`, `source`, `version` y `deltaKg`. Usa `deltaKg: null` para «Peso inicial» y `0` para «Peso estable». La variación incluye la medición anterior aunque quede fuera del rango. Usa `nextCursor` con el mismo rango. `from` es inclusivo, `to` exclusivo y `limit` admite entre 1 y 100. Omite el rango para cargar todo el historial. La API ordena del más reciente al más antiguo.

El alta de la ficha puede generar un registro `INITIAL`. Las altas desde el historial son `MANUAL`. Ambas admiten editar y eliminar. Después de guardar o eliminar, vuelve a cargar historial, gráfica y ficha. Ante `409`, recarga antes de volver a guardar. El módulo mantiene `Animal.weight` como peso de la medición más reciente y lo limpia cuando se elimina la última medición.

Las preferencias por cuenta, la importación clínica y la descarga XLSX están en el plan de las siguientes entregas.
