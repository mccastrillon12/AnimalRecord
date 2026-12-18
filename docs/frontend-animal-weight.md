# Flutter · Módulo de peso

Implementa la pantalla de peso con el Bearer de la sesión y el UUID del animal. Reutiliza los componentes de formulario, fechas, confirmación y descarga que ya usa la app.

## Rutas

| Acción | Llamado |
| --- | --- |
| Historial o rango de la gráfica | `GET /animals/{animalId}/weights?from=2026-11-01&to=2026-12-01` |
| Registrar | `POST /animals/{animalId}/weights` con `Idempotency-Key` UUID |
| Editar | `PUT /animals/{animalId}/weights/{weightId}` |
| Eliminar | `DELETE /animals/{animalId}/weights/{weightId}?version=1` |
| Leer preferencias | `GET /users/me/weight-preferences` |
| Guardar preferencias | `PUT /users/me/weight-preferences` |
| Descargar el historial completo | `GET /animals/{animalId}/weights/export` |
| Historial del antiguo tutor | `GET /animal-ownership-history/{periodId}/weights` |

## Historial y gráfica

La lectura devuelve `animalId`, `currentWeightKg`, `items` y `nextCursor` cuando hay otra página. Cada ítem contiene `id`, `date`, `weightKg`, `source`, `version` y `deltaKg`. Los orígenes posibles son `INITIAL`, `MANUAL`, `CLINICAL_HISTORY` y `DEWORMING` («Desparasitación»).

- La API ordena del más reciente al más antiguo. Para la gráfica, dibuja los registros en orden ascendente y conserva los IDs cuando varios registros caen el mismo día. Usa el `birthDate` de la ficha para la edad cuando esté disponible.
- Usa `currentWeightKg` para el peso actual. Si es `null`, todavía no hay mediciones en el historial. `deltaKg: null` representa «Peso inicial» y `deltaKg: 0`, «Peso estable». La variación usa la medición cronológicamente anterior aunque quede fuera del rango consultado.
- Pide rangos civiles `YYYY-MM-DD`, con `from` inclusivo y `to` exclusivo. Envía los mismos límites al seguir `nextCursor` como `cursor`. `limit` admite de 1 a 100. El historial completo puede paginarse sin límites de fecha.
- Presenta **Editar** y **Eliminar** para los tres orígenes del historial activo. Guarda la `version` que llegó con el ítem y refresca gráfica, historial y ficha al confirmar una escritura.

## Registrar, editar y eliminar

```json
{ "date": "2026-11-25", "weight": 12.5, "unit": "KG" }
```

- Deja «hoy» preseleccionado al registrar. Usa `America/Bogota` para el límite del día y exige un peso mayor que cero. Si el tutor escribe en kg o en lb, actualiza el otro campo con la conversión. Envía el valor y la unidad que editó el tutor. La equivalencia es `1 lb = 0.45359237 kg`.
- Genera una `Idempotency-Key` por alta y reutilízala al reintentar el mismo envío. El alta responde `201` y la repetición de la misma intención, `200` con el mismo ID.
- Al editar, incluye `version` junto con `date`, `weight` y `unit`. Para borrar, pide confirmación antes del `DELETE` y pasa `version` en la consulta. Un borrado confirmado responde `204`.
- Ante `400`, deja el formulario abierto y corrige los datos. Ante `409`, recarga para revisar la versión del registro, la clave reutilizada o el estado del traspaso. Trata `403` como falta o pérdida de acceso y `404` como registro o corte histórico ausente.

## Preferencias personales

```json
{ "unit": "LB", "favorableTrend": "LOSS" }
```

La preferencia se comparte entre los animales de la misma cuenta. El valor inicial es `KG` con `GAIN` favorable. Guarda ambos campos con `PUT`. Convierte `weightKg` y `deltaKg` al presentar libras. Muestra flecha arriba para aumento y abajo para pérdida, y pinta de verde la tendencia que se configuró como favorable. Los valores canónicos siguen guardados en kg.

## Alta inicial e historia clínica

- En el alta de la ficha, `weight` sigue expresado en kg. Cuando se envía, el historial de peso registra el valor inicial con la fecha de creación del animal. El `PUT` de ficha registra como manual un cambio explícito de peso.
- Tras aceptar una revisión por `PUT /medical-documents/{documentId}/review`, vuelve a consultar el historial. La aceptación inicial de una extracción `CLINICAL_HISTORY` para un solo animal añade el peso validado de `patient.weight` cuando tiene una unidad reconocible y `documentDate` válido en formato civil. Ejemplo de peso válido `"27,5 lb"`.
- Las historias sin fecha comprobable, sin unidad identificable o asociadas a varios animales no generan una medición automática. Editar o borrar una medición clínica desde Peso es independiente del archivo médico. Un reintento de aceptación conserva el estado de la medición.
- Al crear una desparasitación con peso, el backend guarda una medición con
  `appliedOn` y el origen `DEWORMING`.
  [Integración desde Desparasitación](./frontend-animal-deworming.md#peso-en-el-historial-del-animal).

## Descarga y traspasos

- Descarga `/export` como bytes y usa el nombre enviado en `Content-Disposition`. El MIME es `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. El archivo incluye todo el historial activo en orden cronológico, con fecha, kg, lb, variación en kg y origen. Las preferencias de pantalla se aplican en la app.
- Tras confirmar un traspaso, el nuevo tutor usa las mismas rutas activas y sus propias preferencias. El tutor anterior usa el `periodId` cerrado y recibe `readOnly: true`, `capturedAt` y los registros que tenía al traspasar. Los traspasos previos al módulo pueden devolver `404` para este corte.

## Aceptación en Flutter

1. Crea un animal con peso, agrega un pesaje en lb, edítale la fecha y elimina el peso más reciente. Comprueba el orden, las variaciones y el peso actual.
2. Cambia de unidad y sentido favorable, vuelve a abrir la pantalla y verifica que otra cuenta conserve sus propias preferencias.
3. Acepta una historia clínica con peso y fecha para un animal, y repite la aceptación. Debe aparecer una sola medición clínica. Repite con una historia sin fecha y comprueba que el historial permanezca igual.
4. Abre el XLSX y verifica las columnas y los registros fuera del rango visible. Transfiere el animal y comprueba el historial activo del nuevo tutor y el corte de solo lectura del anterior.
