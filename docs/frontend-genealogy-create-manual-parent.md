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

- `childAnimalId` identifica a Pelos, la cría registrada. El backend
  valida que su único progenitor confirmado sea la raíz de la rama.
- El alta responde `201` con el mismo `id` de rama y el nuevo
  `partner` de tipo `MANUAL`. Pelos queda con ambos IDs en
  `children[].parentIds`. Si los tutores son distintos, se reutiliza
  la primera aceptación registrada para ese flujo y los períodos
  vigentes. Athena aparece al guardar, sin pasar por la bandeja.
- Si la primera aceptación no se puede verificar o el lugar ya está
  ocupado, la API devuelve `409`. Refresca la rama y el estado de la
  primera solicitud. Mantén el espacio disponible si `partner` es `null`.
- Tras el alta, recarga la rama desde el animal en pantalla. En el árbol
  de Pelos, dibuja a Athena como progenitora según `parentIds`. En el de
  Silvestre, muestra a Athena en `partner`. Abre su ficha manual con
  `partner.id` y `familyBranchId`; respeta `readOnly`. Si
  `partner.treeAnimalId` está presente, identifica el árbol que guarda
  la ficha. En su ausencia, usa `root.id`.

Un reintento con el mismo cuerpo y clave devuelve `200` con la misma
rama y el mismo ID manual. Para invertir a Silvestre y Athena, conserva
las rutas y cambia los UUID y los datos del registro.

[Reemplazar un progenitor registrado desde la cría](./frontend-genealogy-manual-parent-replacement.md).
