# Instrucciones para la IA de frontend · Agenda en Flutter

Implementa Agenda en el módulo Flutter existente. Conecta el calendario, la
lista por día, el botón «+», el detalle y sus acciones de editar y eliminar a
las rutas de este documento. Reutiliza el cliente HTTP autenticado, el selector
de animales propios y los componentes de notificaciones de la app.

El usuario puede crear, consultar, editar y eliminar eventos manuales de su
agenda, con cero, uno o varios animales propios. Al confirmarse un traspaso,
las citas que aún no han terminado se copian al destinatario con los animales
aceptados. El original conserva las demás asociaciones vigentes y sale de la
agenda del tutor anterior cuando pierde la última. Las citas terminadas quedan
en la agenda anterior y sus asociaciones siguen ligadas a su período de propiedad.
[Guía de integración de citas transferidas](./frontend-calendar-transfer-events.md).
La agenda también incluye próximas dosis de vacunas y desparasitaciones.
Consulta el [contrato de eventos vinculados](./frontend-calendar-dose-and-transfer-expiry.md#próximas-dosis).
«Compartir con» queda fuera de esta primera versión.
Si la aceptación de un traspaso devuelve un conflicto por trabajo médico
pendiente, usa la [guía breve de esa respuesta](./frontend-transfer-calendar-medical-conflict.md).

## Rutas

Todas requieren `Authorization: Bearer <token>`.

| Acción | Ruta | Contrato |
| --- | --- | --- |
| Cargar un rango | `GET /calendar/events?from=2026-12-01&to=2027-01-01` | `{ items, nextCursor? }`. `from` inclusivo y `to` exclusivo, ambos `YYYY-MM-DD`. Admite `timeZone`, `limit` de 1 a 100 y `cursor`. |
| Abrir un evento | `GET /calendar/events/{id}` | Evento vigente. Usar esta ruta también al abrir un aviso. |
| Crear | `POST /calendar/events` | Cuerpo de evento y `Idempotency-Key` UUID. `201` en el alta y `200` con el evento vigente al repetir la misma intención. |
| Editar | `PUT /calendar/events/{id}` | Cuerpo completo del evento más `version`, tomada del último detalle. Devuelve la versión nueva. |
| Eliminar | `DELETE /calendar/events/{id}?version=1` | `204` y sin cuerpo. Repetir el retiro de un evento propio ya eliminado devuelve `204`. |

Al abrir Agenda o cambiar la semana o el mes, pide los límites de la vista. El
listado trae eventos que se solapan con el rango, incluso si empezaron antes de
`from`. Sigue `nextCursor` con el mismo rango y la misma zona hasta terminar y
usa el `id` para actualizar las tarjetas. Agrupa los eventos por día y hora en
la zona de la vista. Mantén las fechas civiles de «Todo el día» y muestra una
sola tarjeta por evento en cada día que ocupa, aunque tenga varios animales.
La zona por defecto es `America/Bogota`.

## Crear un evento

1. El botón «+» abre «Nuevo evento». Usa el día seleccionado como inicio del
   formulario. Captura nombre, fecha de inicio y fin, «Todo el día», notas,
   animales asociados y recordatorio. Valida que el nombre tenga contenido y
   que el fin sea posterior al inicio. El nombre admite hasta 200 caracteres
   y las notas hasta 5.000.
2. En «Asociar animal», permite seleccionar varios animales de la cuenta
   y quitar cada selección. Envía sus UUID en `animalIds`. Si el usuario
   apaga el selector o guarda sin animales, envía `animalIds: []`.
3. Al guardar, envía `POST /calendar/events` con el cuerpo y una
   `Idempotency-Key` UUID. Mientras se procesa, desactiva Guardar. Si vence la
   solicitud de red, reintenta el mismo cuerpo con la misma clave. Si el
   usuario cambia lo que quiere guardar, genera una clave nueva.
4. Con `201` o `200`, usa el `id` y la `version` devueltos, cierra el formulario
   y recarga el rango visible. Muestra el evento una sola vez por día incluso
   si el POST se repitió.

Para un evento con hora, convierte la fecha y hora elegidas a UTC y envía
instantes ISO 8601 con `Z`. Conserva `timeZone` para mostrar la hora del evento
y programar el recordatorio en la zona elegida.

```json
{
  "name": "Consulta de revisión de Thor y Luna",
  "notes": "Llevar ambas fichas",
  "allDay": false,
  "startsAt": "2026-12-16T19:00:00.000Z",
  "endsAt": "2026-12-16T20:00:00.000Z",
  "timeZone": "America/Bogota",
  "animalIds": [
    "df2300cc-c793-472e-b228-000000000003",
    "df2300cc-c793-472e-b228-000000000004"
  ],
  "reminder": { "enabled": true, "daysBefore": [7, 1, 0] }
}
```

Para «Todo el día», envía `allDay: true`, `startDate` y `endDate` en formato
`YYYY-MM-DD`. `endDate` es exclusivo. Para una cita que ocupa solo el 16 de
diciembre, envía `2026-12-16` y `2026-12-17`. Oculta las horas en el formulario
y conserva las fechas civiles al listar, incluso si cambia la zona de la vista.

## Abrir y editar un evento

1. Al tocar una tarjeta, llama `GET /calendar/events/{id}`. El detalle devuelve
   `id`, `version`, `createdAt`, `updatedAt`, los campos editables y
   `animals: [{ id, name, code }]`. Muestra el nombre, el horario o «Todo el día»,
   las notas, las antelaciones activas y un enlace por animal devuelto.
2. Al tocar Editar, precarga el formulario con el detalle y conserva `id`,
   `version`, `timeZone`, `animalIds` y los ajustes de recordatorio. Al cambiar
   entre evento con hora y «Todo el día», envía únicamente los campos de fecha
   del modo elegido.
3. Envía `PUT /calendar/events/{id}` con el formulario completo y la `version`
   del detalle que se está editando. Si se omiten los animales, las notas o el
   recordatorio, se guardan vacíos o apagados. Con `200`, sustituye el detalle
   por la respuesta, conserva la versión nueva y recarga el rango visible.
4. Ante un timeout o `409`, vuelve a leer el detalle. Conserva el borrador
   mientras el usuario revisa los cambios. Si el servidor ya tiene la edición,
   muestra el resultado guardado. Si cambió desde otra sesión, ofrece aplicar
   el borrador sobre la versión actual después de revisarlo.

Ejemplo de edición que convierte la cita en un evento de todo el día, conserva
un animal y apaga el recordatorio. En una edición real usa la versión del GET.

```json
{
  "version": 1,
  "name": "Revisión de Thor",
  "notes": "Llevar la ficha",
  "allDay": true,
  "startDate": "2026-12-16",
  "endDate": "2026-12-17",
  "timeZone": "America/Bogota",
  "animalIds": ["df2300cc-c793-472e-b228-000000000003"],
  "reminder": { "enabled": false, "daysBefore": [7, 1, 0] }
}
```

## Eliminar un evento

1. Desde el detalle, pide confirmación al tocar Eliminar. Usa el `id` y la
   `version` vigentes en `DELETE /calendar/events/{id}?version={version}`.
2. Con `204`, cierra el detalle, quita la tarjeta de la vista y recarga el
   rango. La respuesta no tiene JSON. Si se pierde la respuesta, repetir el
   DELETE del evento propio ya eliminado también devuelve `204`.
3. Si devuelve `409`, recarga el detalle antes de ofrecer otra eliminación.
   Si devuelve `404`, cierra el detalle y refresca Agenda. Los recordatorios
   pendientes del evento eliminado dejan de enviarse.

## Errores del formulario

- `400` indica datos inválidos. Señala el campo cuando se pueda identificar y
  conserva los datos del formulario.
- `403` al asociar un animal indica que la cuenta no puede seleccionarlo.
  Refresca los animales propios para que se pueda corregir la selección.
- `404` al abrir un evento indica que ya no está disponible para la sesión.
- `409` también puede indicar un animal reservado para traspaso o una clave
  de creación reutilizada con datos distintos. Actualiza el detalle o
  el selector afectado antes de volver a enviar.

## Recordatorios y navegación

- Usa las tres etiquetas de vacunación, «Una semana antes» (`7`), «Un día antes»
  (`1`) y «El mismo día» (`0`). Permite elegir varias y guarda el interruptor en
  `reminder.enabled`. Cuando está activo, requiere al menos una selección.
- Los avisos se programan a las 09:00 de la zona del evento. Para una cita con
  hora que empieza antes de las 09:00, el aviso del mismo día se programa para
  el inicio de la cita. El backend recupera trabajo durante el día civil del
  aviso y antes de que termine el evento. Editar la fecha, apagar el recordatorio
  o eliminar el evento invalida los envíos pendientes que dejaron de corresponder.
- Campanita y push usan `type: "CALENDAR_EVENT_REMINDER"`, con `calendarEventId`.
  En push también recibes `notificationId` y `schemaVersion`. Crea el canal de
  Android `animal_calendar` y abre Agenda consultando el detalle con el Bearer
  actual. Si el detalle devuelve `404`, muestra Agenda. La notificación de
  pantalla bloqueada usa texto genérico.

## Verificación de integración

1. Crear una cita sin animales y otra con dos. Abrir desde la lista y mostrar
   ambos enlaces. Editar y eliminar desde el detalle. Recargar semana y mes.
2. Crear un evento de todo el día que cruza el límite del mes y comprobar que
   aparece en los dos rangos. Enviar fechas válidas y comprobar el fin exclusivo.
3. Transferir un animal asociado. Verificar que el evento sigue con el creador,
   que conserva los otros animales y que el nuevo tutor no ve ese evento.
4. Probar las opciones `7`, `1` y `0`, verificar campanita y push en Android/iOS,
   y probar que un aviso viejo no se vuelve a enviar después de reprogramar o
   eliminar. Simular un timeout en la creación y verificar que el reintento
   recupera el mismo ID.
5. Abrir el mismo evento en dos sesiones. Guardar cambios en la primera y
   verificar que la segunda recupera el detalle al recibir `409` al editar
   o eliminar con la versión anterior.
