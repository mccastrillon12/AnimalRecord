# Flutter · Push de decisiones de genealogía y vínculo de hermanos

## Solicitudes y decisiones

- Usa el canal Android `animal_genealogy`. Incorpora `ANIMAL_GENEALOGY_ACCEPTED` y `ANIMAL_GENEALOGY_REJECTED` al parser de push. Mantén las variantes `ANIMAL_GENEALOGY_RESPONSE_ACCEPTED` y `ANIMAL_GENEALOGY_RESPONSE_REJECTED` para leer la campanita del receptor.
- El emisor de la solicitud recibe el push de la decisión final. El payload tiene `schemaVersion: "1"`, `type`, `notificationId` y `genealogyRequestId`. Para hermanos, agrega `relationship: "SIBLING"`, `sourceName` y `targetName`. La campanita expone esos tres campos en `genealogySibling`, cuando estén disponibles.
- Al tocar el push, consulta `GET /notifications/{notificationId}` con la sesión activa y verifica `id`, `type` y `genealogyRequestId`. Abre `GET /animal-genealogy/requests/{genealogyRequestId}` y usa su estado vigente. Una solicitud `SIBLING` pendiente conserva el mensaje de invitación. Muestra la confirmación solo cuando el detalle indique `ACCEPTED`.
- Usa `notification.title` y `notification.body` al mostrar el push. La aceptación de hermanos dice «Vínculo de hermanos establecido» y, por ejemplo, «Luna y Thor ahora son hermanos.». La campanita devuelve el mismo texto en `title` y `text`.

## Vínculo directo de hermanos

Cuando un tutor confirma el vínculo entre dos fichas registradas de su cuenta, el aviso es `ANIMAL_GENEALOGY_LINK_ADDED`. El push lleva `schemaVersion: "1"`, `type`, `notificationId`, `animalId`, `relationship: "SIBLING"`, `sourceName` y `targetName`. El aviso devuelve el parentesco y los nombres en `genealogyAddition`, junto a `relativeAnimalId`. Admite también las adiciones de rama que llevan `familyBranchId`.

Valida `id`, `type` y `animalId` contra el aviso autorizado antes de abrir el árbol de `animalId`. Identifica la tarjeta por `notificationId`, compartido entre la campanita y el push.

En QA, usa dos cuentas para aceptar una solicitud y rechazar otra. Comprueba que el emisor reciba el push de cada decisión y que cada alerta abra el aviso correcto. Prueba también un vínculo directo, su reintento y la apertura desde segundo plano en Android e iOS.
