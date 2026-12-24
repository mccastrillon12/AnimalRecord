# Flutter · Próximas dosis en Agenda y vencimiento de transferencias

## Próximas dosis

Después de confirmar un carné, modificar el recordatorio o guardar una desparasitación, refresca Agenda e Inicio. Usa el listado habitual `GET /calendar/events?from=2030-02-01&to=2030-03-01` y el detalle `GET /calendar/events/{id}`. El backend escribe los eventos junto al registro médico. Flutter solo envía la operación del registro.

Cada aplicación con próxima fecha genera un evento por animal. La fecha se muestra incluso con `reminder.enabled: false`. Usa `startDate` como día civil en `America/Bogota` y `endDate` como límite exclusivo.

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "version": 1,
  "name": "Próxima vacuna — Luna",
  "allDay": true,
  "startDate": "2030-02-28",
  "endDate": "2030-03-01",
  "timeZone": "America/Bogota",
  "reminder": { "enabled": false, "daysBefore": [] },
  "source": {
    "type": "VACCINATION",
    "animalId": "22222222-2222-4222-8222-222222222222",
    "documentId": "33333333-3333-4333-8333-333333333333",
    "vaccinationId": "rabies"
  }
}
```

El ejemplo muestra los campos relevantes. El evento también contiene `animalIds`, `animals`, `notes`, `createdAt` y `updatedAt`. En desparasitación, `source` contiene `type: "DEWORMING"`, `animalId` y `recordId`. La ausencia de `source` identifica un evento manual.

- En eventos vinculados muestra «Abrir registro». La edición y la eliminación directas desde Agenda devuelven `409` con `message: "CALENDAR_DOSE_EDIT_AT_SOURCE"`. La edición bidireccional queda pendiente de acuerdo.
- El `PATCH /medical-documents/{documentId}/vaccination-reminders/{vaccinationId}` usa `documentVersion` y `enabled`. El carné se guarda por animal con su propio ID. Usa el documento de la ficha correspondiente. Desactivar conserva los días. La API requiere una configuración previa para activar el interruptor.
- Para desparasitación, envía `nextDoseDate` y `reminderDays` con el formulario habitual. Una lista vacía apaga avisos. Una fecha nula con lista vacía retira el evento. La edición conserva el límite de 48 horas del registro.
- El aviso usa `CALENDAR_EVENT_REMINDER` con `calendarEventId`. Abre el evento con la sesión vigente. Si el origen se retiró y el detalle devuelve `404`, refresca la lista. Tras una transferencia, consulta el ID de la copia del nuevo tutor.

## Transferencias

Las solicitudes nuevas vencen a las 120 horas de su creación. Usa siempre el `expiresAt` devuelto por el servidor, incluso al reintentar. La solicitud vencida sale de ambos listados `PENDING` y permanece en el historial.

Una decisión tardía devuelve `409` con `message: "ANIMAL_TRANSFER_EXPIRED"`. Recarga `GET /animal-transfers/{id}` y oculta las acciones si el estado es `EXPIRED`. El detalle contiene `expiredAt`, `decidedAt: null` y los ítems vencidos. Sigue paginando mientras `nextCursor` tenga valor.

Refresca Mis animales, Inicio y la campanita al volver a la app o al alcanzar el plazo. El propietario recupera la ficha con `transferStatus: null` y `readOnly: false` cuando queda libre. La campanita del emisor recibe un solo `ANIMAL_TRANSFER_EXPIRED` por solicitud. Para volver a transferir, inicia una solicitud con nueva clave y autorización.

## Edad en la ficha compartida

El servidor formatea la edad en la página web. Comprueba al abrir el enlace que 12 meses se lean «1 año», 13 «1 año y 1 mes» y 18 «1 año y 6 meses». El rango de 132 a 180 meses se muestra como «Aprox. 11–15 años». Flutter sigue compartiendo el enlace habitual.
