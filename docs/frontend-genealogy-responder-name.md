# Flutter · Nombre de quien respondió en Genealogía

- Agrega `String? responderName` a los modelos de aviso y detalle de solicitud.
  La campanita lo recibe en `GET /notifications`,
  `GET /notifications/{id}` y `PATCH /notifications/{id}/read` para
  los avisos de decisión que recibe el solicitante.
- Al mostrar un aviso, usa su propio `responderName`. El nombre se guardó
  cuando ese tutor respondió y sigue siendo el mismo aunque cambie su
  perfil. Si viene vacío, es `null` o falta en la respuesta, usa el
  texto genérico del aviso.
- En `GET /animal-genealogy/requests/{requestId}`, `senderName` identifica
  al solicitante y `responderName` identifica a quien tomó la última decisión
  registrada. En una solicitud aceptada o rechazada, es quien cerró la
  solicitud. Puede ser `null` si nadie respondió, si venció, si se canceló o
  si la decisión es anterior a este cambio.

| Tipo del aviso al solicitante | Qué mostrar |
| --- | --- |
| `ANIMAL_GENEALOGY_APPROVAL_ACCEPTED` | «María Ruiz aceptó. Aún faltan aprobaciones». Abrir el detalle usando `genealogyRequestId` y mostrar el estado vigente. |
| `ANIMAL_GENEALOGY_ACCEPTED` | «María Ruiz aceptó la solicitud». El parentesco ya quedó confirmado. |
| `ANIMAL_GENEALOGY_REJECTED` | «María Ruiz rechazó la solicitud». |

Identifica cada aviso por su `id`. Una misma solicitud puede tener varios
avisos con distinto `responderName`. El push del teléfono sigue siendo
genérico.

## Prueba de aceptación

Envía una solicitud que requiera dos aprobaciones. María acepta primero y
Camila acepta o rechaza después. El solicitante ve un aviso parcial de María
y un aviso final de Camila. El detalle muestra el estado final y el nombre
de Camila. Marcar el aviso de María como leído conserva su nombre.
