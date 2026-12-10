# Flutter · Crear manualmente al segundo progenitor

Reutiliza el `familyBranchId` de la primera filiación registrada. El
registro manual se crea en el árbol del animal propio que envía el alta.

## Elegir el flujo de la primera filiación

Envía la solicitud inicial con el Bearer del tutor que actúa y una
`Idempotency-Key` UUID.

| Quién inicia | Solicitud inicial | Quién acepta |
| --- | --- | --- |
| Silvestre | `POST /animals/{silvestreId}/genealogy/family-child-requests` con `{"child":{"type":"REGISTERED","animalId":"<pelosId>"}}` | Pelos |
| Pelos | `POST /animals/{pelosId}/genealogy/first-parent-requests` con `{"parentAnimalId":"<silvestreId>"}` | Silvestre |

Guarda `familyChild.familyBranchId`. La cuenta que recibe la propuesta
usa `POST /animal-genealogy/requests/{requestId}/decision` con
`{"decision":"ACCEPT"}`. Tras la aceptación, ambas cuentas pueden cargar
la misma rama con `GET /animals/{animalId}/genealogy/family-branches`.
En la rama, `partner` es `null` y Pelos solo tiene a Silvestre en
`parentIds`.

## Completar desde «Pareja 1» o «Prog. 2»

Desde Silvestre usa su UUID en la ruta. Desde Pelos usa el suyo. Envía
el token de ese tutor y una nueva `Idempotency-Key` para esta operación.

```http
POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner
```

```json
{
  "type": "MANUAL",
  "childAnimalId": "<pelosId>",
  "details": {
    "name": "Athena",
    "sex": "FEMALE"
  }
}
```

- `childAnimalId` identifica a la cría registrada que se usa para iniciar.
  El backend usa `familyBranchId` para incluir todas las crías cuyo único
  progenitor confirmado es la raíz. Todas comparten el mismo ID manual.
- El alta responde `201` con la rama. Si el tutor que actúa es dueño de
  todos los registros implicados, `partner.type` es `MANUAL` y se actualizan
  de inmediato los `children[].parentIds` elegibles.
- Si intervienen otros tutores, `partner` sigue en `null` y
  `pendingPartner.candidate` contiene la ficha propuesta de tipo `MANUAL`.
  Lee `pendingPartner.process.children` para obtener cada par
  `{childId, requestId}` y dibujar sus filiaciones propuestas con línea
  discontinua. Una cría en `READY` espera al resto de la rama.
  Conserva las líneas confirmadas según `parentIds`.
- Abre cada aviso de aprobación por su `genealogyRequestId`. Habilita las
  acciones si `familyPartner.approvals.canDecide` es `true`. Envía
  `{"decision":"ACCEPT"}` o `{"decision":"REJECT"}` a
  `POST /animal-genealogy/requests/{requestId}/decision`. La propuesta ya
  incluye el consentimiento de quien la inició. Cada cuenta responde una
  vez por cría que requiera su aprobación.
- Consulta el estado común en `GET /animal-genealogy/requests/{processId}`
  usando `pendingPartner.process.id`. El solicitante puede cancelar con
  `POST /animal-genealogy/requests/{processId}/cancel`. Tras rechazo,
  cancelación o vencimiento, la recarga muestra las filiaciones previas.
  Ante un `409`, recarga la rama antes de intentar otra alta.
- Tras el alta, recarga la rama desde el animal en pantalla. En el árbol
  de Pelos, dibuja a Athena como progenitora según `parentIds`. En el de
  Silvestre, muestra a Athena en `partner`. Abre su ficha manual con
  `partner.id` y `familyBranchId`; respeta `readOnly`. Si
  `partner.treeAnimalId` está presente, identifica el árbol que guarda
  la ficha. En su ausencia, usa `root.id`. Habilita la foto o la edición
  después de que el candidato esté confirmado en `partner`.

Un reintento con el mismo cuerpo y clave devuelve `200` con el resultado
original. Usa `GET /animals/{animalId}/genealogy/family-branches` para el
estado vigente.

### Aviso de confirmación

La campanita entrega `ANIMAL_GENEALOGY_LINK_ADDED` una vez por tutor afectado.
Usa `title` y `text`, o `genealogyAddition.actorName` para construir el mensaje.
El `animalId` del aviso sirve para abrir la genealogía del animal propio.
`genealogyAddition.familyBranchId` identifica la rama para la recarga.

[Reemplazar un progenitor registrado desde la cría](./frontend-genealogy-manual-parent-replacement.md).
