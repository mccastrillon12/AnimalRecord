# Flutter · Citas copiadas al transferir animales

El backend reparte las citas que aún no han terminado cuando confirma el
cambio de dueño de un animal. Esto incluye una cita de día completo si el
traspaso ocurre ese día. La pantalla de traspaso conserva el flujo actual.

## Qué aparece en cada agenda

| Cita antes de transferir A | Tutor anterior | Nuevo tutor |
| --- | --- | --- |
| Asociada a A y B | La cita original queda asociada a B | Una copia asociada a A |
| Asociada solo a A | La cita sale de la agenda | Una copia asociada a A |

- Al volver a Agenda después de un traspaso, refresca el rango visible desde `GET /calendar/events`. Usa el `id` de cada evento para actualizar la lista. Durante un traspaso de varios animales, una copia puede ganar asociaciones y subir de versión a medida que se confirman los cambios de dueño.
- Usa `animalIds` y `animals` de cada respuesta. Una cita con diez vacas, de las que se transfieren cinco, debe verse una vez en cada cuenta. Cada cuenta verá las cinco vacas que le corresponden.
- Actualiza el original con la versión vigente del servidor. Si deja de llegar en el rango, retíralo de la lista local. Al abrir su ID desde una notificación antigua, un `404` permite volver a Agenda y refrescarla.
- Comprueba que un traspaso pendiente, rechazado o cancelado conserve la Agenda del destinatario sin citas del remitente. Repite la aceptación y verifica que el mismo evento no se duplique.

## Notas y recordatorios de la copia

- En `GET /calendar/events/{id}`, muestra `notes`, `reminder.enabled` y `reminder.daysBefore` tal como llegan. Una copia nueva conserva estos valores del evento original y tiene su propio `id`. El backend programa los avisos vigentes para el nuevo tutor.
- Prueba una cita futura con notas y un recordatorio activo. Tras el traspaso, abre la copia, confirma los mismos valores y verifica que su aviso abra esa copia. Los eventos copiados antes del ajuste se pueden editar desde Agenda.
- El original conserva sus recordatorios mientras siga asociado a animales del tutor anterior. Sus avisos pendientes dejan de enviarse cuando la cita sale de esa agenda por la transferencia del último animal.
