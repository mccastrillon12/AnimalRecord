# Flutter · Fecha de fallecimiento

Integra `deathDate` en la ficha propia y en los nodos registrados de Genealogía. Usa el cliente autenticado y los formularios existentes.

## Ficha propia

`GET /animals/{id}` devuelve `deathDate` como `YYYY-MM-DD` o `null`. Muéstrala como fecha civil, sin conversión de zona horaria.

Para confirmar «Fallecimiento del paciente», envía `PUT /animals/{id}` con este cuerpo:

```json
{
  "isActive": false,
  "deactivationReason": "Fallecimiento del paciente"
}
```

- El servidor guarda el día de confirmación en `America/Bogota`. El formulario solo pide el motivo. Usa `deathDate` como campo de lectura y recarga la ficha y Genealogía tras el `200`.
- Reintentar o editar mientras siga fallecido conserva la fecha. Reactivar o guardar otro motivo deja `deathDate: null`.
- Ante `400`, conserva el formulario y permite corregir los datos. Ante `409`, recarga antes de volver a guardar.

## Genealogía

Estas rutas son relativas a `/animals/{animalId}/genealogy`.

| Consulta | Dónde leer `isAlive` y `deathDate` |
| --- | --- |
| `GET /registered-animals?code=...` o `?q=...` | En el detalle o en cada resultado de `items`. |
| `GET /registered-links` | En `items[].animal`, si existe. |
| `GET /connected/{relativeAnimalId}` | En `animal` y en los nodos de la sección solicitada. |
| `GET /family-branches` | En miembros `REGISTERED` de `root`, `partner` y `children`. |

Si `isAlive` es `false`, muestra «Fallecido» aun con fecha `null`. Calcula la edad al fallecer cuando conoces `birthDate` y `deathDate`. Para registros anteriores, el backend usa la fecha guardada o una inactivación fechada. Trata un campo ausente en un corte histórico como fecha desconocida.

**Verifica** que ficha, Buscar ID y rama muestren la misma fecha al confirmar y recargar. Repite la operación al día siguiente y comprueba que conserva la fecha inicial.
