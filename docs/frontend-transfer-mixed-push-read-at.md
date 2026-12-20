# Flutter · Push de transferencia mixta y lectura de avisos

## Push de resultado mixto

Cuando termina una transferencia con animales aceptados y rechazados, el emisor recibe el push `ANIMAL_TRANSFER_MIXED_RESULT`. Agrega este tipo al parser y a la validación del push de transferencias. Usa el canal Android `animal_transfers`.

```json
{
  "schemaVersion": "1",
  "type": "ANIMAL_TRANSFER_MIXED_RESULT",
  "notificationId": "11111111-1111-4111-8111-111111111111",
  "transferId": "22222222-2222-4222-8222-222222222222"
}
```

Al tocar el push, consulta `GET /notifications/{notificationId}` con la sesión activa. Comprueba que `id`, `transferId` y `type` coincidan con el push. Abre el resumen con `GET /animal-transfers/{transferId}` y trata `PARTIALLY_ACCEPTED` como un resultado final. Si el aviso ya no está disponible para esa sesión, mantén al usuario en su bandeja. Usa `notificationId` para identificar el mismo aviso en el push y en la campanita.

## `readAt` en la bandeja

`GET /notifications` y `GET /notifications/{id}` devuelven `readAt: null` si el aviso está sin leer y una fecha ISO si ya se leyó. En Dart, mapéalo a `DateTime?`. Durante el despliegue, interpreta también un campo ausente como sin leer para admitir servidores anteriores.

Consultar el aviso conserva su estado. Cuando el usuario lo marque como leído, envía `PATCH /notifications/{id}/read` y actualiza el contador con `GET /notifications/unread-count`.

En QA, transfiere dos animales, acepta uno y rechaza el otro. Comprueba en la cuenta emisora que el push abre el mismo aviso de la campanita, que inicialmente tiene `readAt: null` y que dos llamadas para marcarlo como leído conservan la primera fecha y descuentan el aviso una sola vez.
