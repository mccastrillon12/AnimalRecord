# Flutter · Citas copiadas al transferir animales

El backend copia automáticamente los eventos futuros cuando confirma el
cambio de dueño de un animal. La pantalla de traspaso conserva el flujo actual.

- Al volver a Agenda después de un traspaso, refresca el rango visible desde `GET /calendar/events`. Usa el `id` de cada evento para actualizar la lista. Durante un traspaso de varios animales, una copia puede ganar asociaciones y subir de versión a medida que se confirman los cambios de dueño.
- Usa `animalIds` y `animals` de cada respuesta. Una cita con diez vacas, de las que se transfieren cinco, debe verse una vez en cada cuenta. Cada cuenta verá las cinco vacas que le corresponden.
- Comprueba que un traspaso pendiente, rechazado o cancelado conserve la Agenda del destinatario sin citas del remitente. Repite la aceptación y verifica que el mismo evento no se duplique.

## Notas y recordatorios de la copia

- En `GET /calendar/events/{id}`, muestra `notes`, `reminder.enabled` y `reminder.daysBefore` tal como llegan. Una copia nueva conserva estos valores del evento original y tiene su propio `id`. El backend programa los avisos vigentes para el nuevo tutor.
- Prueba una cita futura con notas y un recordatorio activo. Tras el traspaso, abre la copia, confirma los mismos valores y verifica que su aviso abra esa copia. Los eventos copiados antes del ajuste se pueden editar desde Agenda.
