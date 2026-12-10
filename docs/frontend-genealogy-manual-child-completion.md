# Flutter · Completar la pareja con una cría manual

Este ejemplo usa una única cría. Para incluir a las crías elegibles de una
rama con varias, sigue el [proceso conjunto](./frontend-genealogy-branch-parent-approvals.md).

Desde **Pareja 1** en la rama de Athena, usa **Buscar ID** para seleccionar
al Silvestre registrado. Conserva el `id` de la rama y el `id` manual de
Pelos en `children`.

```http
POST /animals/{athenaId}/genealogy/family-branches/{familyBranchId}/partner-requests
Authorization: Bearer <token del tutor de Athena>
Idempotency-Key: <uuid>
```

```json
{
  "candidateAnimalId": "<silvestreId>",
  "manualChildId": "<id manual de Pelos>"
}
```

- Envía `manualChildId` para una cría `MANUAL` de la rama de origen con
  Athena como único progenitor. Para una cría `REGISTERED`, usa
  `childAnimalId`. La rama determina cuáles crías tienen un lugar parental
  disponible.
- En `PENDING`, usa `pendingPartner.candidate` para mostrar a Silvestre
  como propuesta. Sigue dibujando la filiación de Pelos desde el
  `parentIds` vigente. Si Silvestre pertenece al mismo tutor, la API
  puede responder `ACCEPTED` al crear la solicitud.
- El tutor de Silvestre abre el aviso y consulta
  `GET /animal-genealogy/requests/{requestId}`. La cría figura en
  `familyPartner.children` con `type: "MANUAL"`. Usa
  `familyPartner.approvals.canDecide` para habilitar las acciones.
  La aceptación se envía a
  `POST /animal-genealogy/requests/{requestId}/decision` con
  `{"decision":"ACCEPT"}`.
- Tras `ACCEPTED`, recarga
  `GET /animals/{animalId}/genealogy/family-branches`. En los árboles de
  Athena y Silvestre, la rama y Pelos conservan sus IDs. Pelos devuelve
  `parentIds: ["<athenaId>", "<silvestreId>"]`. Usa el árbol de origen para gestionar la ficha
  manual y `readOnly` para controlar la edición compartida.

Repite el envío con el mismo cuerpo y la misma clave si hay un fallo de
red. Consulta el detalle para recuperar el estado vigente.

**Agregar detalles** sigue usando el flujo de pareja manual. El envío
anterior parte de la ficha registrada de Athena que contiene la rama.
