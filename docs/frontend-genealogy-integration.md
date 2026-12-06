# Instrucciones para la IA de frontend · Genealogía en Flutter

Implementa el círculo azul y el «+» central sobre la misma rama persistida. Reutiliza el cliente HTTP, los modelos de animales, los formularios, el buscador y la bandeja de solicitudes que ya existan en Flutter. Usa el [contrato de genealogía](./animal-genealogy-strategy.md#ramas-con-segundo-progenitor-por-completar) como referencia del backend.

## Modelo y recarga del árbol

1. Carga `GET /animals/{animalId}/genealogy/family-branches`. La respuesta es `{ items, nextCursor? }`. Cada rama trae `{ id, root, partner, children, revision, pendingPartner? }`. Guarda `id` como `familyBranchId` y úsalo como clave de la rama, incluso después de editar la pareja o reabrir la pantalla.
2. Representa `partner: null` como círculo azul. Si existe `pendingPartner: { requestId, candidate, expiresAt, allowsChildWrites? }`, muestra la reserva y abre su solicitud al tocarla. Durante la reserva, el «+» sigue disponible si `allowsChildWrites` es `true`. Una reserva antigua puede omitir ese campo.
3. Renderiza `children` como crías confirmadas. Si una cría trae `parentIds`, úsalo como la filiación efectiva, incluso si la lista está vacía o contiene al animal que ocupaba el lugar de pareja. Si el campo falta, usa `root.id` y el `partner.id` vigente, si existe. Un cambio de pareja no implica cambiar las líneas parentales que indica `parentIds`.
4. Recupera los pendientes con `GET /animal-genealogy/requests?familyBranchId={id}&status=PENDING&direction=OUTGOING` y con `direction=INCOMING`. Pagina cada consulta mientras haya `nextCursor`, incluso si una página viene vacía. Une los resultados por `request.id`. Muestra las propuestas `familyChild` como pendientes, separadas de `children`, y la reserva `familyPartner` en el lugar de pareja.
5. Si la pantalla combina ramas con vínculos sueltos, reutiliza el nodo del animal por su UUID (`relativeAnimalId` en el listado de vínculos) y el del registro manual por su `id`. Conserva las relaciones y la agrupación por rama. Una vista histórica usa `GET /animal-ownership-history/{periodId}/genealogy/family-branches` y queda en modo lectura.

El miembro de una rama trae `{ id, type, name, code?, birthDate?, treeAnimalId?, parentIds? }`. Cuando un registro manual trae `treeAnimalId`, usa ese animal para operar sobre el registro o su foto. Ver una rama desde la ficha de una cría o un antiguo progenitor no habilita su edición. Para completar el lugar o asociar una filiación previa se actúa desde la raíz propia. La pareja registrada vigente puede proponer nuevas crías desde su propio animal con el mismo `familyBranchId`.

## Elegir la ruta al guardar

Las rutas de esta tabla son relativas a `/animals/{animalId}/genealogy`. Usa el Bearer de la sesión. En las altas y las solicitudes de rama envía `Idempotency-Key` con un UUID por intención de guardado.

| Acción | Método y ruta | Cuerpo JSON |
| --- | --- | --- |
| Crear la primera cría manual o registrada propia | `POST /family-branches` | `{ "child": <cría> }` |
| Solicitar la primera cría de otro tutor | `POST /family-child-requests` | `{ "child": <cría registrada> }` |
| Incorporar una cría con filiación individual ya confirmada | `POST /family-child-requests` | `{ "child": <cría registrada>, "associateConfirmed": true }`. Incluye `familyBranchId` si ya se eligió una rama. |
| Agregar directamente desde el «+» | `POST /family-branches/{familyBranchId}/children` | `<cría>` como cuerpo completo. |
| Agregar desde el «+» con aprobación | `POST /family-child-requests` | `{ "familyBranchId": "<uuid>", "child": <cría> }` |
| Completar el círculo azul por **Agregar detalles** o **Buscar ID** de un animal propio | `POST /family-branches/{familyBranchId}/partner` | `<pareja>` como cuerpo completo. |
| Reservar el círculo azul por **Buscar ID** de un animal de otro tutor | `POST /family-branches/{familyBranchId}/partner-requests` | `{ "candidateAnimalId": "<uuid>" }`. Admite `"inviteChildrenSeparately": true`. |

Las sustituciones `<cría>` y `<pareja>` toman una de estas formas:

```json
{ "type": "MANUAL", "details": { "name": "Luna" } }
```

```json
{ "type": "REGISTERED", "animalId": "<uuid-del-animal>" }
```

En **Buscar ID**, usa `GET /registered-animals?code=...` para el código exacto o `GET /registered-animals?q=...` para sugerencias. Usa `id` devuelto como UUID y `sameOwner` para decidir el tipo de alta. Para una pareja registrada ya presente en la rama, determina si es propia con los IDs de los animales de la sesión o con la búsqueda por su código. Usa el nombre y el correo enmascarado solo para la vista previa. El servidor revalida la propiedad al escribir.

### Fallecimiento en Buscar ID

- En el detalle por código, muestra «Fallecido» cuando `isAlive` sea `false`.
  Si `deathDate` es `null`, muestra el estado sin fecha. Si trae una fecha, usa
  `YYYY-MM-DD` como fecha civil. Calcula la edad al fallecer solo si también
  viene `birthDate`. Las sugerencias por `q` siguen siendo vistas previas.
- En la ficha de un animal propio, muestra una fecha opcional junto al motivo
  «Fallecimiento del paciente». Guarda por `PUT /animals/{id}` con
  `{ "isActive": false, "deactivationReason": "Fallecimiento del paciente", "deathDate": "2026-11-01" }`.
  Usa `deathDate: null` para borrar la fecha. Omitirla al editar conserva la
  fecha conocida si la ficha sigue marcada como fallecida. Reactivar la ficha
  o cambiar el motivo limpia la fecha anterior.

El alta directa devuelve una **rama** y su ID está en `response.id`. El POST de aprobación de cría devuelve una **solicitud** y el ID de rama está en `response.familyChild.familyBranchId`. En el POST de pareja externa está en `response.familyPartner.familyBranchId`. El `response.id` de una solicitud identifica la solicitud. Tras crear la primera propuesta externa ya existe la rama, aunque `children` todavía esté vacío. Para un vínculo anterior sin rama, integra la acción de asociación mediante `associateConfirmed`. Las acciones del círculo azul y del «+» usan las rutas persistentes de la tabla.

### Matriz de aprobación del «+»

| Pareja en la rama | Cría manual o de la cuenta en sesión | Cría registrada de otra cuenta |
| --- | --- | --- |
| Lugar vacío | Alta directa | Solicitud al tutor de la cría |
| Manual | Alta directa | Solicitud al tutor de la cría |
| Registrada de la cuenta en sesión | Alta directa | Solicitud al tutor de la cría |
| Registrada de otra cuenta | Solicitud al tutor de la pareja | Una solicitud para los tutores externos correspondientes |

Aplica la matriz desde el animal propio que inicia el alta. Si se inicia desde la pareja registrada en lugar de la raíz, la otra ficha de la pareja es `root`. Envía una sola solicitud por cría. Si los dos animales externos tienen el mismo tutor, el backend requiere una sola aprobación. Mientras está pendiente, la propuesta mantiene las filiaciones que fueron presentadas. Si se abrió con el lugar vacío y después se completa la pareja, aceptar esa propuesta agrega la filiación aprobada con la raíz.

## Bandeja y decisiones

- Abre `GET /animal-genealogy/requests/{requestId}` al tocar una propuesta, un aviso de campanita o un push con `genealogyRequestId`. En la UI usa `familyChild.child` para identificar la cría y `familyPartner` para la reserva. `target` puede identificar a la cría o a otro progenitor según el caso.
- Muestra `senderName` del detalle al abrir la campanita. Si es `null` o falta,
  usa «Otro tutor». En solicitudes con varias aprobaciones, el campo siempre
  identifica a quien la inició. Lee el nombre de la API al abrir la app desde
  el push y conserva el texto genérico de la notificación del teléfono.
- Ofrece **Aceptar** y **Rechazar** para una solicitud `PENDING` si `familyChild.approvals.canDecide` es `true`. Si `approvals` no viene, ofrece las acciones para una solicitud entrante `PENDING`. Para una solicitud saliente pendiente, ofrece cancelar.
- Decide con `POST /animal-genealogy/requests/{requestId}/decision` y `{ "decision": "ACCEPT" }` o `{ "decision": "REJECT" }`. Usa `POST /animal-genealogy/requests/{requestId}/cancel` para cancelar.
- Un `200` con `status: "PENDING"` y `approvals.viewerDecision: "ACCEPT"` registra la decisión de esta cuenta. Muestra «Pendiente de otra aprobación» y desactiva los botones de decisión. Solo `ACCEPTED` confirma la propuesta. Tras la decisión, recarga el detalle, la rama visible y sus pendientes según corresponda. `REJECTED`, `CANCELLED` y `EXPIRED` retiran el pendiente y conservan los integrantes confirmados.
- Para una pareja externa aceptada con `familyPartner.childRequestIds`, muestra la pareja en el lugar y consulta las invitaciones por cría. Cada ID es una propuesta distinta. El backend puede elegir esta modalidad aunque Flutter no envíe `inviteChildrenSeparately`.

## Retirar o reemplazar la pareja

- Pareja manual. Llama `DELETE /animals/{treeAnimalId}/genealogy/manual-relatives/{relativeId}` con el ID manual. Usa el animal raíz si falta `treeAnimalId`.
- Pareja registrada. Llama `DELETE /animals/{animalId}/genealogy/registered-links/{partnerAnimalId}?relationship=PARTNER` desde el animal propio de la pareja. `{partnerAnimalId}` es el UUID del otro animal de la relación.
- Tras `204`, vuelve a listar `GET /family-branches` y selecciona la rama por el mismo `familyBranchId`. `partner: null` vuelve a habilitar **Agregar detalles**, **Buscar ID** y el «+». Renderiza las filiaciones que devuelve cada cría mediante `parentIds`. Las ramas activas que antes se guardaron con `partnershipEnded: true` también se leen con el lugar abierto.
- Usa la misma ruta del círculo azul para colocar una nueva pareja. La filiación de cada cría se confirma por separado cuando requiere aprobación. Para solicitar que una pareja ya colocada se vincule a una **cría registrada existente** con un lugar parental disponible, envía `POST /animals/{animalId}/genealogy/family-child-requests` con `{ "familyBranchId": "<uuid>", "child": { "type": "REGISTERED", "animalId": "<uuid>" }, "linkExistingChild": true }` desde la raíz propia. Si ya tiene dos progenitores, conserva su filiación y muestra la pareja en el espacio correspondiente.

## Reintentos y errores

- Genera el UUID al iniciar el envío y reutiliza la clave, la ruta y el cuerpo al reintentar la misma intención. Una respuesta `201` indica creación y `200` puede reproducir el resultado inicial, incluido `PENDING`. Después de un reintento, consulta el detalle para conocer el estado vigente. Un cambio de intención usa otra clave.
- Ante `409`, vuelve a leer la rama y el detalle de la solicitud antes de ofrecer reintentar. La pareja, el cupo parental, la reserva, el vencimiento o la propiedad pueden haber cambiado. Un cierre puede incluir `closureReason: "BRANCH_CHANGED"` o `"OWNER_CHANGED"`. Trata `403` como acceso denegado y `404` como recurso ausente o fuera del alcance de la sesión.

## Explorar las parejas de una pareja

- Desde el árbol propio de Spot, toca a Kiara y consulta
  `GET /animals/{spotId}/genealogy/connected/{kiaraId}?section=family-branches`.
  Usa las ramas devueltas para mostrar a Eithan y a sus crías con Kiara, con los
  `parentIds` que correspondan. Si hay vínculos anteriores a las ramas, consulta
  `section=registered-links` para los vínculos confirmados de Kiara.
- Para abrir el árbol de Eithan, conserva el UUID de Spot como raíz y envía
  `GET /animals/{spotId}/genealogy/connected/{eithanId}?via={kiaraId}&section=family-branches`.
  Sigue `nextCursor` en la sección que estés mostrando. La respuesta marca
  `readOnly: true` y solo permite navegar por saltos confirmados.

## Pruebas de aceptación en Flutter

1. Crear una cría propia o manual y comprobar que ambos controles conservan el ID. Repetir con una cría externa, aprobar desde su cuenta, agregar una segunda cría con el «+» y comprobar que ambas quedan en la misma rama.
2. Probar las combinaciones de la matriz. Con dos tutores externos distintos, la primera aceptación mantiene `PENDING`. Con una sola cuenta externa para ambos animales, llega una sola solicitud.
3. Completar el círculo azul con detalles, con un animal propio y con uno externo. Para este último caso, comprobar la reserva, la disponibilidad del «+» y la apertura de la solicitud desde la campanita.
4. Asociar un vínculo individual confirmado a una rama y comprobar que la cría se ve una vez y conserva sus progenitores.
5. Retirar una pareja registrada con crías, recargar, agregar otra cría y colocar una nueva pareja. Verificar que la rama conserva su ID y que las filiaciones previas permanecen. Repetir el retiro con pareja manual y probar una rama cerrada del formato anterior.
6. Simular un timeout y repetir el mismo POST con la misma clave. Reabrir la pantalla, paginar los pendientes y comprobar que no hay crías o solicitudes duplicadas.
7. Buscar por código un animal fallecido con fecha y otro sin fecha. Verificar
   el cálculo de edad cuando se conocen ambas fechas. Abrir una solicitud con
   dos aprobadores y verificar el mismo nombre en ambos detalles y un push
   genérico. Desde Spot, abrir Kiara y comprobar que aparecen Eithan y sus crías.
