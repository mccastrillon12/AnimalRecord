# Flutter · Completar el progenitor de una rama

Aplica al agregar un progenitor registrado mediante **Buscar ID** a una rama
con crías. Usa el mismo `familyBranchId` desde la ficha del progenitor o desde
la de una cría registrada. Envía el UUID del animal propio que está abierto en
la ruta y el UUID del candidato en el cuerpo.

```http
POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner-requests
Authorization: Bearer <token>
Idempotency-Key: <uuid>
```

```json
{ "candidateAnimalId": "<id-de-mamá>", "childAnimalId": "<id-de-luna>" }
```

`childAnimalId` es opcional y valida que la cría pertenezca a la rama con un
solo progenitor confirmado. Para referenciar una cría manual usa `manualChildId`
desde el árbol de origen. Con Luna, Negro y otras crías elegibles, el backend
incluye a todas, aunque el cuerpo solo indique a Luna. La lista la decide el
backend a partir de la rama. Omite `inviteChildrenSeparately` al completar el
progenitor para que aplique el proceso conjunto. En un reintento conserva el
cuerpo y la `Idempotency-Key` y consulta el detalle para leer el estado actual.

## Progreso y avisos

- El POST devuelve `familyPartner.process` cuando abre un proceso conjunto.
  La rama lo devuelve como `pendingPartner.process` en `family-branches`.
  Incluye `{ id, status, children: [{ childId, requestId, status }] }`.
- Cada aviso individual trae su `genealogyRequestId`. Usa
  `GET /animal-genealogy/requests/{requestId}` para mostrar la cría de ese
  aviso. Habilita las acciones cuando `familyPartner.approvals.canDecide`
  sea `true`. Envía `{"decision":"ACCEPT"}` o `{"decision":"REJECT"}` a
  `POST /animal-genealogy/requests/{requestId}/decision` con ese ID individual.
  Un tutor con tres crías elegibles que requieren su decisión recibe tres
  avisos y responde a cada uno.
- Lee `GET /animal-genealogy/requests/{processId}` para ver el grupo completo.
  Obtén `processId` de `familyPartner.processId` en la solicitud individual, o
  de `process.id` en la rama o al crear. El solicitante puede cancelar todo
  mediante `POST /animal-genealogy/requests/{processId}/cancel`.
- Si una respuesta anterior o de una sola cría trae `familyPartner.approvals`
  directamente, sigue usando el ID de esa solicitud para responder.

## Árbol y recarga

Mientras el proceso esté `PENDING`, usa `pendingPartner.candidate` y los
`childId` de `process.children` para dibujar las filiaciones propuestas con
línea discontinua. Conserva las líneas sólidas desde `children[].parentIds`.
Una cría en `READY` completó sus propias aprobaciones y sigue pendiente de
que terminen las demás. Si todos los permisos corresponden al tutor que actúa,
el POST puede devolver `ACCEPTED` de inmediato.

Tras cada decisión, recarga el detalle del proceso y
`GET /animals/{animalId}/genealogy/family-branches`. Al completar el proceso,
la rama conserva su ID, `partner` pasa a estar confirmado y `parentIds` incluye
los dos progenitores de cada cría elegible. Al rechazar, cancelar o vencer,
desaparece la propuesta y se conservan los `parentIds` confirmados.

Prueba con dos y con cinco crías. Inicia una vez desde el progenitor y otra
desde una cría. Compara IDs y progreso desde las fichas de los tutores, aprueba
cada aviso por separado y verifica que las líneas cambien a sólidas juntas.
