# Flutter · Completar la familia de Silvestre, Athena y Pelos

Este ejemplo usa una única cría explícita. Si la rama contiene varias crías
elegibles, usa el [proceso conjunto de la rama](./frontend-genealogy-branch-parent-approvals.md).

Usa los UUID de las fichas, el Bearer del tutor que actúa y una
`Idempotency-Key` UUID por intención en los POST de creación. Conserva la
clave y el cuerpo al reintentar un envío. Lee el estado vigente con
`GET /animal-genealogy/requests/{requestId}` después de decidir o reintentar.

## 1. Silvestre agrega a Pelos como cría

```http
POST /animals/{silvestreId}/genealogy/family-child-requests
```

```json
{ "child": { "type": "REGISTERED", "animalId": "<pelosId>" } }
```

Guarda `id` y `familyChild.familyBranchId` de la respuesta. En la rama
pendiente, la pareja es `null` y Pelos se muestra como propuesta usando
`familyChild.child` de las solicitudes pendientes. Al recibir el aviso,
el tutor de Pelos usa `POST /animal-genealogy/requests/{requestId}/decision`
con `{"decision":"ACCEPT"}`. Recarga la rama. Pelos ya figura en
`children` con `parentIds: ["<silvestreId>"]`.

## 2. Silvestre completa esa misma rama con Athena y Pelos

```http
POST /animals/{silvestreId}/genealogy/family-branches/{familyBranchId}/partner-requests
```

```json
{ "candidateAnimalId": "<athenaId>", "childAnimalId": "<pelosId>" }
```

Usa el `familyBranchId` guardado en el paso 1. El campo `childAnimalId`
selecciona la cría que ya está confirmada en la rama y reúne pareja y
filiación en la misma solicitud. Es incompatible con
`inviteChildrenSeparately: true`.

- Al recibir el aviso, el tutor consulta el detalle por
  `genealogyRequestId`. `source` es Silvestre, `target` es Athena,
  `familyPartner.children[0]` es Pelos y
  `familyPartner.initiatorAnimalId` identifica quién inició. Muestra
  **Aceptar** y **Rechazar** si el estado es `PENDING` y
  `familyPartner.approvals.canDecide` es `true`.
- Si el backend verifica que Pelos aceptó la primera filiación en esa rama
  con los mismos tutores, la aceptación de Athena basta. Si falta ese
  antecedente, Pelos también decide sobre el mismo `requestId`. El estado
  `PENDING` con una aprobación registrada indica que aún faltan decisiones.
  Si todos los permisos ya corresponden al tutor que actúa, la creación
  puede devolver `ACCEPTED` directamente.
- Durante `PENDING`, muestra a Athena desde `pendingPartner.candidate`
  como propuesta y conserva solo a Silvestre en `parentIds`. Para rechazar,
  envía `{"decision":"REJECT"}` a la misma ruta de decisión. El solicitante
  puede cancelar con `POST /animal-genealogy/requests/{requestId}/cancel`.
- Tras `ACCEPTED`, recarga `family-branches` y `registered-links`.
  Silvestre y Athena son pareja, y Pelos devuelve
  `parentIds: ["<silvestreId>", "<athenaId>"]`. Los tres árboles
  comparten la rama. La operación se completa al resolver la solicitud.

## 3. Iniciar desde Pelos o Athena

Desde Pelos puedes usar la ruta del paso 2 con `{pelosId}` en lugar de
`{silvestreId}`. Si la pantalla aún no tiene el `familyBranchId`, como
al iniciar desde Athena, selecciona a Silvestre y Pelos por código usando
`GET /animals/{animalId}/genealogy/registered-animals?code={code}` y envía
sus UUID con el de Athena.

```http
POST /animals/{animalId}/genealogy/family-completion-requests
```

```json
{
  "rootAnimalId": "<silvestreId>",
  "candidateAnimalId": "<athenaId>",
  "childAnimalId": "<pelosId>"
}
```

Usa en la ruta el UUID del animal propio desde el que se inicia. La API
ubica la rama ya confirmada de Silvestre y Pelos y devuelve
`familyPartner.familyBranchId`. Si Pelos inicia y Silvestre ya dio su
consentimiento en esa rama mediante `first-parent-requests`, solo decide
Athena. En los demás casos la API determina si también requiere a
Silvestre. Si Athena inicia, aprueban Silvestre y Pelos. Si dos animales
tienen el mismo tutor, este decide una sola vez por solicitud.
[Flujo completo desde Pelos](./frontend-genealogy-child-first-and-search.md).
Para cargar los pendientes, usa
`GET /animal-genealogy/requests?direction=INCOMING&status=PENDING&familyBranchId={id}`
o `direction=OUTGOING` para las propuestas enviadas.

Las solicitudes abiertas con el contrato anterior conservan el flujo
original. Si una solicitud de pareja anterior sigue pendiente, su emisor
puede cancelarla y enviar la del paso 2 con una nueva clave. Si la pareja
ya se aceptó con invitaciones separadas, sigue los `childRequestIds` de
esa solicitud.

Si Pelos ya tiene un vínculo individual confirmado y todavía carece de
rama, Silvestre puede asociarlo con `POST /family-child-requests` bajo su
ruta de genealogía usando el mismo objeto `child` del paso 1 y
`"associateConfirmed": true`. Usa el `familyBranchId` devuelto para el
paso 2. Si falta el antecedente de aceptación en esa misma rama, Pelos
también deberá decidir sobre la propuesta conjunta.
