# Flutter · Buscar ID y empezar la familia desde la cría

## Buscar ID

- Usa `GET /animals/{animalId}/genealogy/registered-animals?q=AR-F0` para
  sugerencias. La respuesta `{ "items": [...] }` contiene todas las
  coincidencias, ordenadas por código y sin incluir al animal de la ruta.
  Renderiza la lista completa con un componente de construcción diferida
  como `ListView.builder`. La API entrega las coincidencias en una respuesta.
- Para el código completo usa `?code=AR-F055`. Devuelve una ficha de
  vista previa o 404. Envía solo uno de `q` y `code`, y usa el UUID
  devuelto en `id` para vincular.

### Especie en Buscar ID

- Lee `species` en la ficha de `?code=` y en cada elemento de `items` de
  `?q=`, también para animales de otros tutores. Los valores son `DOG`,
  `CAT`, `BOVINE` y `EQUINE`. Si el dato guardado no se puede identificar,
  llega `null`. El campo `id` sigue siendo el UUID que se envía al vincular.
- Antes de seleccionar una pareja, un progenitor, una cría o un hermano
  registrado, compara `species` con la del animal de la ficha de origen.
  Si la ficha todavía usa `PERRO`, `GATO`, `BOVINO` o `EQUINO`, normaliza
  esos valores a `DOG`, `CAT`, `BOVINE` o `EQUINE`, respectivamente.
  Filtra o deshabilita las coincidencias de otra especie. Si alguna especie
  es desconocida, muestra que falta ese dato. Los formularios de familiares
  manuales conservan su cuerpo actual.
- En las escrituras y en `POST /animal-genealogy/requests/{id}/decision`
  con `ACCEPT`, interpreta el campo `message` de HTTP 409.
  `GENEALOGY_SPECIES_MISMATCH` puede mostrarse como «Los animales deben ser
  de la misma especie». `GENEALOGY_SPECIES_UNKNOWN` puede mostrarse como
  «No se pudo verificar la especie de uno de los animales». Conserva el
  estado anterior de la rama o recárgala si hubo una actualización
  optimista. Una solicitud pendiente conserva su estado y sus aprobaciones
  previas si la aceptación devuelve uno de estos errores.

Para validar en QA, busca el mismo animal de otro tutor por código y por
prefijo y compara `species`. Comprueba que un candidato de otra especie
quede inhabilitado y que un 409 conserve la rama y la filiación mostradas.

## 1. Pelos solicita a Silvestre como primer progenitor

Con el Bearer del tutor de Pelos y un UUID en `Idempotency-Key`, envía

```http
POST /animals/{pelosId}/genealogy/first-parent-requests
```

```json
{ "parentAnimalId": "<silvestreId>" }
```

Guarda `id` y `familyChild.familyBranchId`. En el detalle, `source`
es Pelos, `target` es Silvestre y `familyChild.initiatedByChild` es
`true`. Si el estado es `PENDING`, usa el detalle de la solicitud para
dibujar a Silvestre como pendiente. El espacio «Prog. 2» es visual.

Silvestre acepta con `POST /animal-genealogy/requests/{id}/decision`
y `{"decision":"ACCEPT"}`. Al aceptar, la rama aparece en
`GET /animals/{animalId}/genealogy/family-branches` para ambos tutores,
con Silvestre en `root`, `partner: null` y Pelos en `children` con
`parentIds: ["<silvestreId>"]`. Si los dos animales tienen el mismo tutor,
la creación puede devolver `ACCEPTED` directamente.

## 2. Pelos completa la misma rama con Athena

Usa una nueva `Idempotency-Key` para esta intención.

```http
POST /animals/{pelosId}/genealogy/family-branches/{familyBranchId}/partner-requests
```

```json
{ "candidateAnimalId": "<athenaId>", "childAnimalId": "<pelosId>" }
```

- Antes de la aceptación, la rama conserva la filiación de Silvestre y
  muestra a Athena como propuesta en `pendingPartner.candidate`.
- Athena decide sobre el nuevo `id` con la misma ruta de decisión.
  Si Silvestre ya aceptó el paso 1 y siguen vigentes los mismos períodos
  de propiedad, su aprobación se reutiliza. Si la API requiere más
  aprobaciones por falta de ese antecedente o por un cambio de tutor,
  usa `familyPartner.approvals.canDecide` y el estado de la misma solicitud.
- Después de `ACCEPTED`, recarga `family-branches` y `registered-links`.
  Usa el mismo ID de rama y dibuja a ambos progenitores desde
  `children[].parentIds`. Silvestre y Athena son pareja.

Al reintentar un envío, reutiliza su clave y su cuerpo. Consulta el detalle
con `GET /animal-genealogy/requests/{id}` para recuperar el estado vigente.
