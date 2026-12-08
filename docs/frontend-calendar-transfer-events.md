# Flutter · Citas copiadas al transferir animales

El backend copia automáticamente los eventos futuros cuando confirma el
cambio de dueño de un animal. La pantalla de traspaso conserva el flujo actual.

- Al volver a Agenda después de un traspaso, refresca el rango visible desde `GET /calendar/events`. Usa el `id` de cada evento para actualizar la lista. Durante un traspaso de varios animales, una copia puede ganar asociaciones y subir de versión a medida que se confirman los cambios de dueño.
- La copia tiene un ID propio y conserva título, fechas y zona horaria. `notes` llega vacío y `reminder.enabled` llega en `false`. El destinatario puede editarla con el flujo habitual y activar sus recordatorios.
- Usa `animalIds` y `animals` de cada respuesta. Una cita con diez vacas, de las que se transfieren cinco, debe verse una vez en cada cuenta. Cada cuenta verá las cinco vacas que le corresponden.
- Comprueba que un traspaso pendiente, rechazado o cancelado conserve la Agenda del destinatario sin citas del remitente. Repite la aceptación y verifica que el mismo evento no se duplique.
