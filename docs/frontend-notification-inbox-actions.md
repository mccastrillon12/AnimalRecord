# Flutter · Acciones de bandeja y resultados de transferencias

Usa el Bearer de la cuenta destinataria y el `id` individual del aviso.
Las dos rutas aceptan un cuerpo vacío.

| Acción | Ruta | Respuesta |
| --- | --- | --- |
| Marcar como no leído | `PATCH /notifications/{id}/unread` | `200` con el aviso actualizado y `readAt: null`. |
| Eliminar de la bandeja | `DELETE /notifications/{id}` | `204`. Repetir el borrado de un aviso propio devuelve `204`. |

Un UUID ajeno o inexistente devuelve `404`. Tras borrar, el listado deja de
mostrar el aviso y su detalle devuelve `404`. Marcar como no leído un aviso
borrado devuelve `404`. Leer, revertir y eliminar operan sobre un solo ID.
Si la UI agrupa avisos, aplica la acción al aviso individual. Refresca la
bandeja y `GET /notifications/unread-count` tras confirmar la operación. Usa
el contador global incluso si la pantalla muestra una sola página. La
solicitud de origen conserva su estado y las decisiones registradas.

## Abrir el resultado de una transferencia

La aceptación total, el rechazo total y el resultado mixto generan un aviso
al emisor y programan su push con la configuración de transferencias existente.
[Cambios de push mixto y lectura](./frontend-transfer-mixed-push-read-at.md).

```json
{
  "schemaVersion": "1",
  "type": "ANIMAL_TRANSFER_ACCEPTED",
  "notificationId": "80495dfe-697c-49ce-8bd8-aabb3ab25804",
  "transferId": "dfeed525-d77f-4183-8de7-c591fe877593"
}
```

En el rechazo, `type` es `ANIMAL_TRANSFER_REJECTED` y se envía el ID de
ese aviso. Amplía `TransferPushTarget.parse` y `matches` para los tres tipos.
Al abrir el push, consulta `GET /notifications/{notificationId}` con la
sesión actual y verifica el tipo y el `transferId` antes de abrir el
detalle. Si el aviso fue retirado o la cuenta activa no tiene acceso,
conserva la navegación en la bandeja autorizada.

Valida con dos cuentas y dos dispositivos. Reintenta la decisión y
comprueba que haya un solo aviso del resultado en la cuenta emisora.
Lee, revierte y elimina el aviso, alternando dispositivos y consultando
el contador después de cada operación.
