# Estrategia de genealogía animal

Plan del 28 de noviembre de 2026, revisado sobre `fa751c3`. El plan inicial ya
preveía una referencia tipada por recurso en la campanita y el uso del mismo
backend para las fechas. El código actual sirve avisos y push de transferencias
con un modelo ligado a `transferId`. La genealogía se plantea como un módulo
propio. Las reglas identificadas como propuestas siguen abiertas.
[Plan inicial](./animal-transfer-strategy.md#extensión-común-y-revisión-de-fechas--propuesta-del-2026-11-25).

## Primer bloque de backend

El árbol activo se consulta con `GET /animals/{animalId}/genealogy`. Requiere la
sesión del dueño actual y devuelve `{ animalId, items, nextCursor? }`. El límite
por página es de 1 a 50 y por defecto es 20. Un árbol nuevo devuelve `items: []`.
La raíz se identifica con `animalId`. Los parientes manuales aparecen como
ítems y su `anchorId` puede apuntar a la raíz o a un ítem de otra página.

`POST /animals/{animalId}/genealogy/manual-relatives` agrega de inmediato un
pariente sin notificar. Recibe `relationship` (`FATHER`, `MOTHER`, `CHILD`,
`SIBLING`, `PARTNER`) desde la perspectiva del nodo de referencia y `name`
de hasta 100 caracteres. El nuevo ítem es el familiar indicado de ese nodo.
`anchorId` se puede omitir para vincularlo a la raíz. Se admiten `sex`
(`MALE`, `FEMALE`), `birthDate`, `isAlive` (por defecto `true`) y
`deathDate`. Las fechas son civiles `YYYY-MM-DD` y el fallecimiento
requiere `isAlive: false`. El alta usa `Idempotency-Key` UUID y devuelve
201. Repetir la misma intención devuelve el mismo ítem con 200. Reusar la
clave con otro contenido devuelve 409. Una referencia fuera del árbol
devuelve 404 y una reserva de transferencia impide el alta.

La colección `animal_genealogy_manual_relatives` y su índice de página se
preparan al arrancar en la conexión Mongo del backend. Cada alta guarda el
pariente y el vínculo en la misma fila. El ítem nuevo solo se puede unir a
la raíz o a una referencia existente del mismo árbol.

Para agregar una cría manual desde el «+» de una pareja, enviar
`relationship: "CHILD"` y `familyPartnerId` con el ID del segundo progenitor.
`anchorId` identifica al primero, o se omite para usar la raíz. La pareja
manual debe existir en el mismo árbol. Si el segundo progenitor es un animal
registrado, se exige un vínculo de pareja confirmado con la raíz. La cría se
guarda una vez en el árbol de origen y sus lecturas activas e históricas
incluyen `familyPartnerId`. La foto sigue asociada al ID de la cría manual.

`familyBranchId` es contexto de interfaz. Enviarlo a `manual-relatives`
devuelve 400 durante la validación. Para crear la pareja manual de la raíz,
enviar `PARTNER` con sus datos y conservar el `id` devuelto. Usar ese `id`
como `familyPartnerId` al registrar una cría de esa pareja. Si la acción es
agregar una madre manual a una cría manual ya creada, usar `MOTHER` con
`anchorId` igual al `id` de la cría dentro del árbol.

La integración con Flutter incluye la [campanita compartida](#contrato-de-avisos-para-flutter)
y el push de solicitudes entrantes.

## Fotos de parientes manuales

El tutor crea primero el pariente. Si tiene una foto, la envía al backend
con `PUT /animals/{animalId}/genealogy/manual-relatives/{relativeId}/photo`.
La petición multipart usa el campo `file` para JPEG, PNG o WebP de hasta
2 MiB, con formato comprobado por la cabecera del archivo. Requiere sesión
del dueño, `Idempotency-Key` UUID e `If-Match: "0"` para la primera foto.
Para reemplazar una existente, usar la revisión entre comillas que devuelve
el árbol en `items[].photoRevision`. Un **200** devuelve `{ photoRevision }`.
Tras un fallo de red, **502** o **503**, repetir la misma clave, archivo y
revisión original. Ante un **409**, volver a consultar el árbol antes de
decidir si se intenta otro reemplazo. Durante la reserva del animal, el
backend impide el reemplazo.

Para mostrar la foto, consultar
`GET /animals/{animalId}/genealogy/manual-relatives/{relativeId}/photo/download-url`
con la sesión del dueño actual. Devuelve `{ downloadUrl, expiresIn, photoRevision }`,
con un enlace de 300 segundos a la versión exacta. Los parientes ya guardados
pueden venir sin `photoRevision`. Usar una imagen genérica en ese caso y
renovar el enlace si vence. El árbol solo publica el ID de revisión.

El backend usa el bucket S3 actual, en
`users/{ownerId}/animals/{animalId}/genealogy/{relativeId}/photos/{revision}`.
El PUT condicional y la verificación del tamaño, checksum y versión preservan
cada objeto. El cambio se publica en Mongo con comparación de la revisión
vigente después de verificar S3. Un reemplazo concurrente que pierda esa
comparación puede dejar una versión sin referencia. La operación conserva
las fotos anteriores para futuras capturas y conciliación.

Antes de habilitar el flujo en el ambiente compartido, aplicar la política
de lectura autenticada al prefijo
`users/*/animals/*/genealogy/*` según el aislamiento ya usado por
transferencias. El bucket debe emitir identificadores de versión y la
identidad que ya usa el backend debe poder cargar y leer dichas versiones.
La ruta de foto activa firma exclusivamente el prefijo de su propietario vigente.
[Aislamiento de objetos de transferencia](./application-map.md#aislamiento-y-eventos-de-s3).

## Histórico publicado con la transferencia

En el modo `direct-s3`, cada animal aceptado genera un corte de sus parientes
manuales mientras está reservado. El backend lee la versión exacta de cada
foto, verifica sus bytes y prepara dos destinos protegidos. El anterior queda
bajo `ownership-archives/{archiveId}/genealogy/` y el activo bajo
`genealogy/` del nuevo dueño. Ambos aprovechan el bucket, titular y retención
de la transferencia. Las claves deterministas y el PUT condicional permiten
conciliar un reintento sin reemplazar fotos guardadas. Las copias se realizan
antes de abrir la transacción final.

La transacción vuelve a comparar el árbol, publica la copia y actualiza las
versiones activas al confirmar el cambio de dueño. Una copia pendiente de
validar deja el traspaso en proceso. Los parientes sin foto se incluyen y
el árbol vacío también guarda un corte. La colección
`animal_genealogy_history` se prepara con su índice al arrancar en la
conexión de la aplicación. Solo el dueño del período cerrado puede consultar
su copia.

- `GET /animal-ownership-history/{periodId}/genealogy` admite `limit` y
  `cursor`. Devuelve `{ animalId, periodId, capturedAt, readOnly, items, nextCursor? }`.
  Flutter puede usar el `ownershipHistory.periodId` de la tarjeta histórica.
- `GET /animal-ownership-history/{periodId}/genealogy/manual-relatives/{relativeId}/photo/download-url`
  devuelve el enlace temporal de la versión archivada. Un período ajeno o
  anterior a esta captura devuelve 404. Las transferencias previas a este
  cambio conservan sus expedientes existentes.
- `GET /animal-ownership-history/{periodId}/genealogy/registered-links`
  devuelve el mismo formato paginado que la ruta activa, con `periodId`,
  `capturedAt` y `readOnly: true`. Conserva el parentesco, código y nombre
  registrados al cerrar ese período. Un período ajeno devuelve 404.

## Búsqueda y vínculos de animales registrados

- `GET /animals/{animalId}/genealogy/registered-animals?code=AR-F012`
  busca coincidencia exacta de código completo. Requiere ser dueño de la
  ficha de origen. Devuelve
  `{ id, name, code, sameOwner, birthDate?, ownerName?, ownerEmail?, profilePictureUrl? }`.
  Un código incompleto devuelve 400 y una búsqueda sin coincidencia devuelve 404.
- Para sugerencias, `GET /animals/{animalId}/genealogy/registered-animals?q=AR-F`
  acepta desde la letra de especie, con cero o más dígitos. Normaliza
  mayúsculas y espacios exteriores. Devuelve `{ items }` con hasta 10 resultados
  ordenados por código y excluye al animal de origen. Sin coincidencias devuelve
  `200 { "items": [] }`. Enviar solo uno de `code` o `q`.
- `profilePictureUrl` es opcional en ambas búsquedas y dura 300 segundos.
  El backend firma exclusivamente la foto de perfil registrada bajo la ruta
  del animal y su tutor vigente. La vista previa también está disponible para
  animales de otros tutores. Usar la imagen genérica si falta el campo y repetir
  la búsqueda si vence. El detalle del animal conserva su autorización de dueño.
  En las búsquedas por código exacto y prefijo, `ownerName` es el nombre
  disponible del tutor y `ownerEmail` siempre va enmascarado, por ejemplo
  `l***@e***`. Los campos faltantes se omiten. La ficha completa sigue bajo
  los permisos de su tutor.
- `POST /animals/{animalId}/genealogy/registered-links` recibe
  `{ relativeAnimalId, relationship }` con `FATHER`, `MOTHER`, `CHILD`,
  `SIBLING`, `PARTNER` o `PARENT`. Devuelve 201 al crearlo y 200 al repetir el
  mismo vínculo, incluso desde la perspectiva inversa. Ambos animales deben
  ser del tutor y estar disponibles para escritura. El vínculo se confirma
  de inmediato y sin avisos. Un ciclo de ascendencia devuelve 409.
- Para agregar una cría registrada desde una pareja confirmada, enviar
  `{ relativeAnimalId, relationship: "CHILD", familyPartnerId }` en esa ruta.
  `animalId` y `familyPartnerId` identifican los dos padres. Los tres animales
  deben pertenecer al tutor que llama. La escritura guarda ambos vínculos en
  una transacción y devuelve el vínculo visto desde `animalId`. Responde 201
  si agregó algún vínculo y 200 si ambos ya existían. Flutter puede recargar
  los vínculos de los padres y la cría para mostrar el nuevo estado.
- `GET /animals/{animalId}/genealogy/registered-links` devuelve
  `{ animalId, items, nextCursor? }`. Cada ítem incluye `id`,
  `relativeAnimalId`, `relationship`, `createdAt` y, cuando la ficha existe,
  `animal: { id, name, code, birthDate? }`. La respuesta puede usar `PARENT` cuando la
  relación está confirmada y el rol del progenitor es desconocido. Del lado
  inverso se muestra `CHILD`. La paginación de vínculos y la de parientes
  manuales son independientes.

El backend guarda una sola relación canónica por par y tipo. Una escritura
transaccional de control precede a la comprobación de ascendencia para
ordenar altas simultáneas, incluso con cuatro animales distintos. Las
relaciones de pareja y hermandad se guardan explícitamente. La colección
`animal_genealogy_registered_links`, sus índices y su control se preparan
al arrancar. Al cerrar un traspaso `direct-s3`, la proyección de los vínculos
se guarda junto al corte manual y la ficha activa conserva los vínculos.

## Explorar ramas conectadas

Flutter puede ampliar un nodo registrado desde el árbol de un animal propio
con `GET /animals/{animalId}/genealogy/connected/{relativeAnimalId}`. En la
ruta, `animalId` sigue siendo el animal propio que abrió el árbol y
`relativeAnimalId` es el nodo que se quiere consultar.

- Para un pariente directo, omitir `via`. Para explorar, por ejemplo, la
  cría de una pareja de Thor, usar el UUID de Thor como raíz, el UUID de
  la cría como destino y `via={uuidDeLaPareja}`. Para varios intermedios,
  mandar sus UUID separados por comas en orden. Se admiten hasta tres
  intermedios distintos y cada salto debe tener un vínculo confirmado.
  Una pareja registrada de una rama ya confirmada cuenta como vínculo.
- `section` indica qué se quiere cargar. `registered-links` es el valor
  predeterminado y usa la forma de los vínculos directos.
  `family-branches` devuelve las ramas del nodo con sus parejas y crías
  confirmadas. `manual-relatives` devuelve los registros manuales con
  `id`, `name`, `relationship`, `anchorId` y `familyPartnerId` cuando aplica.
  La respuesta devuelve `{ rootAnimalId, animal, readOnly: true, section, items, nextCursor? }`.
  `animal` contiene `id`, `name`, `code` y `birthDate` cuando existe. Usar `nextCursor` como
  `cursor` de la misma ruta y sección. El `limit` va de 1 a 50 y por
  defecto es 20.
- La vista ampliada es de solo lectura. Usar las rutas habituales del
  animal propio para editar. Las solicitudes pendientes, las fichas, los
  datos de contacto y las fotos privadas quedan bajo sus permisos
  existentes; usar una imagen genérica cuando falte una foto en dicha vista.
- Un camino sin confirmar, con un animal borrado o que pase por un
  animal transferido anteriormente por el usuario y que siga en otra
  cuenta devuelve 404. Una raíz ajena devuelve 403. Un `via` inválido o
  repetido devuelve 400. Para el tutor anterior, abrir el árbol guardado
  con las rutas de `animal-ownership-history`. La expansión es una consulta
  activa; la ficha histórica usa las ramas, los registros manuales y los
  vínculos de su propio corte.

## Flujo de parentesco

1. Desde la ficha de un animal propio, el tutor elige el parentesco y cómo
   agregarlo. En el formulario, indicar siempre la perspectiva. Por ejemplo,
   «Berlín es progenitor de Thor» aparece como «Thor es cría de Berlín» para
   quien abre el árbol desde Berlín.
2. **Buscar por ID.** Usar el código AnimalRecord como texto, con letra de
   especie (`AR-C…`, `AR-F…`, `AR-B…` o `AR-E…`) y ceros iniciales. Para sugerencias
   consultar `q` al escribir, con una pausa breve y descartando respuestas de
   búsquedas anteriores. Enviar el UUID `id` del resultado como `relativeAnimalId`.
3. **Solicitar a otro tutor.** El servidor verifica quién puede actuar sobre el
   animal de origen e identifica al dueño vigente del animal encontrado. El
   emisor ve «Confirmación pendiente» y puede cancelar mientras esté pendiente.
   El receptor consulta el detalle y acepta o rechaza. Al aceptar, se crea un
   único vínculo visible desde ambos animales con su dirección correcta. Al
   rechazar o cancelar, la solicitud conserva su estado y el vínculo pendiente
   sale del árbol.
4. **Agregar detalles.** Crear un registro manual y su vínculo en una sola
   operación, con efecto inmediato y sin avisos. El formulario muestra nombre,
   foto, fecha de nacimiento, sexo, si vive y, cuando aplica, fecha de
   fallecimiento. Propuesta inicial: nombre obligatorio y foto y fechas
   opcionales. Guardar fechas de calendario y validar coherencia si se conocen.
   Usar un ID local al árbol y el almacenamiento existente para las fotos.
   Permitir extender el árbol desde sus referencias manuales dentro de ese
   mismo ámbito. Cualquier vinculación posterior a un animal registrado usa el
   flujo de consentimiento que corresponda.

### Relaciones y validaciones

- **Padre, madre y cría.** Una relación dirigida de progenitor a cría, con rol
  de padre o madre cuando se conoce. La vista inversa sale del mismo vínculo.
  En la búsqueda de registrados, «Progenitor 1» y «Progenitor 2» envían `PARENT`.
  El backend deduce el rol a partir del sexo registrado del pariente. Los roles
  explícitos `FATHER` y `MOTHER` devuelven 400 si contradicen el sexo.
  El límite propuesto es de dos progenitores biológicos por cría. El diseño
  puede representar el parentesco genérico cuando el rol aún es desconocido.
- **Hermano y pareja.** Relaciones recíprocas. La solicitud de hermano descrita
  en el prototipo se traduce en un vínculo de hermandad. La propuesta es
  mantenerla explícita sin adjudicar los progenitores de un animal al otro.
  La pareja por sí sola no establece parentesco con crías. El alta explícita
  desde una pareja confirmada vincula a los dos padres con la cría indicada.
  Un animal admite varias parejas y cada pareja admite varias crías. Se elige
  la pareja en cada alta, sea una cría manual o registrada. Las crías de las
  demás parejas conservan sus vínculos.
- Rechazar vínculos consigo mismo, duplicados directos o inversos y ciclos de
  ascendencia. Revalidar los límites y las versiones al aceptar. La verificación
  de ciclos requiere coordinación transaccional de cambios de topología,
  incluso al confirmar solicitudes concurrentes entre parejas de nodos
  distintas. Confirmar reglas de especie y edad antes de convertirlas en
  bloqueos. Permitir datos de fecha desconocida cuando no se puedan verificar.
- Entre dos animales del mismo tutor, crear el vínculo de inmediato y sin
  avisos. Para animales de cuentas distintas, la
  creación y decisión validan parentesco y permisos en el backend. La vista
  previa y el nodo de otro tutor muestran solo los datos autorizados para la
  genealogía. La lectura puede extenderse por páginas o por ramas del árbol,
  con límites explícitos, aplicando el mismo control a cada referencia.

## Solicitudes entre tutores

Las rutas requieren Bearer. El backend resuelve el destinatario desde
el dueño vigente de la otra ficha. Guarda una vista mínima de cada animal
para que la solicitud se pueda consultar aunque luego cambie el nombre.

| Ruta | Uso |
| --- | --- |
| `POST /animal-genealogy/requests` | Enviar `{ animalId, relativeAnimalId, relationship }` con `Idempotency-Key` UUID. Admite `PARENT` para «Progenitor 1/2». Devuelve 201 o 200 al repetir la misma intención. |
| `GET /animal-genealogy/requests` | Usar `direction=INCOMING` o `OUTGOING`, `limit` de 1 a 50 y `cursor` opcional. Devuelve `{ items, nextCursor? }`. |
| `GET /animal-genealogy/requests/{requestId}` | Consultar el estado como emisor o receptor. Una cuenta ajena recibe 404. |
| `POST /animal-genealogy/requests/{requestId}/decision` | El receptor envía `{ decision: "ACCEPT" }` o `{ decision: "REJECT" }`. |
| `POST /animal-genealogy/requests/{requestId}/cancel` | El emisor cancela sin datos adicionales. |

Para agregar una madre registrada a una cría registrada que ya está en el
árbol, tomar como origen a la cría y enviar su UUID en `animalId`, el UUID de
la madre en `relativeAnimalId` y `relationship: "MOTHER"`. Cuando la cuenta
posee los dos animales, usar `POST /animals/{animalId}/genealogy/registered-links`
con `animalId` en la ruta. Si la madre es de otro tutor, usar el POST de
solicitudes. Si la cuenta posee a la madre y la cría es de otro tutor, usar
la perspectiva inversa con la madre como `animalId` y `relationship: "CHILD"`.
El vínculo materno se agrega a los parentescos existentes de la cría.

Enviar solo los campos del vínculo. Los identificadores de rama como
`familyBranchId` se usan en Flutter. El POST los rechaza con 400 antes de
guardar la solicitud y los avisos. El alta conjunta de una cría entre tutores
requiere otro flujo, con la aprobación de los tutores involucrados.

Cada solicitud devuelve `id`, `direction`, `source` y `target` con
`{ animalId, name, code }`, `relationship`, `status`, `createdAt`,
`expiresAt` y, cuando existe, `resolvedAt`. Al aceptar incluye `linkId`.
El árbol contiene vínculos confirmados. Para mostrar «Confirmación
pendiente», Flutter puede cruzar la lista de solicitudes enviadas.

- Los estados son `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` y
  `EXPIRED`. Repetir un resultado idéntico devuelve el estado guardado. Un
  resultado distinto sobre una solicitud resuelta devuelve 409. Tras un
  fallo de red al enviar, reutilizar la clave y el contenido originales.
- Se mantiene una solicitud pendiente por vínculo. En el modo `direct-s3`,
  cambiar el dueño de cualquiera de los animales cierra las pendientes
  como `CANCELLED` con `closureReason: "OWNER_CHANGED"`. La API también
  compara las versiones actuales de propiedad aunque el animal haya
  regresado a la misma cuenta. Para solicitar otra vez, iniciar una
  intención con una clave nueva.
- A los 30 días, la lectura ya devuelve `EXPIRED` y la decisión devuelve
  409. El ejecutor del backend guarda el vencimiento en lotes y libera
  el vínculo para otra solicitud. La solicitud vencida sigue consultable.
- La aceptación verifica en una transacción ambos dueños y la reserva de
  transferencia, crea el vínculo con la misma validación de ciclos que
  el alta directa y registra el resultado. La colección
  `animal_genealogy_requests` y sus índices se preparan al arrancar.

## Canales de notificación y navegación

Reglas de `Notificaciones.docx`, salvo donde se indica una propuesta. La
campanita conserva los avisos después de leerlos, del más reciente al más
antiguo, y mantiene las acciones de leído existentes. Leer un aviso y tomar
una decisión son operaciones separadas.

| Evento | Quién recibe | Campanita | Push | Acción o destino |
| --- | --- | --- | --- | --- |
| Solicitud nueva por otro tutor | Receptor | Sí | Sí | Abrir la decisión vigente. Al confirmar va a la genealogía del animal. Al rechazar conserva la vista. |
| Agregar una cría a una pareja confirmada que requiere consentimiento | Los tutores externos de los animales involucrados | Sí | Sí | Revisar a la cría y aceptar o rechazar. La rama se confirma cuando se completan las aprobaciones. |
| Completar el segundo progenitor de una rama | Tutor del progenitor propuesto | Sí | Sí | Revisar las crías de esa rama y aceptar o rechazar. La aceptación confirma los vínculos con esas crías. |
| El otro tutor aceptó | Solicitante | Sí | — | El aviso abre la genealogía del animal del solicitante. |
| El otro tutor rechazó | Solicitante | Sí | — | Informativo. |
| Confirmación de la propia respuesta | Receptor | Sí | — | Informativo, tanto para aceptación como para rechazo. |
| Solicitud vencida | Solicitante | Sí | — | Informar que venció sin respuesta y que los animales quedaron sin enlazar. |
| El receptor abre el aviso original vencido | Receptor | Aviso existente | — | Mostrar «El tiempo para enlazar los animales expiró» y ocultar las acciones. |
| Alta manual en el árbol propio | — | — | — | El vínculo aparece al guardar. Para incorporar una cría a una pareja de distintos tutores se envía la solicitud anterior. |
| Enlace entre animales del mismo tutor | — | — | — | El vínculo aparece confirmado al guardar. |

Cada solicitud de genealogía tiene inicialmente **30 días para responder**.
El servidor guarda su vencimiento al crearla, de modo que un cambio futuro
del plazo puede aplicarse a solicitudes nuevas. La recomendación del Word
de mostrar los avisos durante 60 días corresponde a la bandeja. Las
transferencias conservan su plazo de decisión de 60 días. La
cancelación por el emisor aparece en el diseño. Se propone que el aviso
original abra el estado vigente, sin generar otro aviso hasta acordarlo
con producto. La regla de vencimiento aplica a pendientes y
debe bloquear decisiones a partir de `expiresAt`, aunque el cierre en segundo
plano se guarde después.

### Contrato de avisos para Flutter

Las rutas existentes `GET /notifications`, `GET /notifications/{id}`,
`GET /notifications/unread-count`, `PATCH /notifications/{id}/read` y
`PATCH /notifications/read-all` incluyen genealogía. Cada aviso lleva
`id`, `type`, `genealogyRequestId`, `animalId` del animal del tutor que
recibe ese aviso, `itemIds: []`, `title`, `text`, `createdAt` y, cuando
se lee, `readAt`. El modelo compartido de Flutter debe tolerar referencias
opcionales y tipos nuevos. Los avisos de transferencia conservan
`transferId` y su formato actual.

| `type` | Uso |
| --- | --- |
| `ANIMAL_GENEALOGY_REQUEST_RECEIVED` | Consultar `GET /animal-genealogy/requests/{genealogyRequestId}` al abrir desde la campanita o el push. Ofrecer Confirmar y Rechazar si el detalle es entrante y sigue en `PENDING`. Tras confirmar, abrir la genealogía de `animalId`. |
| `ANIMAL_GENEALOGY_ACCEPTED` | El solicitante abre la genealogía de `animalId`. |
| `ANIMAL_GENEALOGY_REJECTED` | Informativo para el solicitante. |
| `ANIMAL_GENEALOGY_RESPONSE_ACCEPTED`, `ANIMAL_GENEALOGY_RESPONSE_REJECTED` | Confirmación informativa para el receptor. |
| `ANIMAL_GENEALOGY_EXPIRED` | Informativo para el solicitante. |

Al abrir un aviso recibido con la solicitud en `EXPIRED`, mostrar el
vencimiento. Para `CANCELLED`, `ACCEPTED` y `REJECTED`, mostrar su
resultado y ocultar los botones. Si una decisión devuelve 409, refrescar
el detalle. Al marcar leído, conservar la solicitud y su estado. La
política general de retención de 60 días de avisos queda pendiente.

### Push y activación

El backend guarda la solicitud, el aviso inicial y su entrada de envío
en la misma transacción. Las respuestas y el vencimiento guardan sus
avisos en la transacción que cambia el estado. Los índices de solicitudes
y bandeja se preparan al arranque con la conexión Mongo existente.
El aviso inicial se crea desde este despliegue. Una solicitud previa
conserva su estado y generará los avisos de respuesta o vencimiento cuando
se resuelva.

Solo el aviso recibido puede salir por FCM. Antes de conceder el envío se
comprueban destinatario, vigencia, versiones de propiedad de ambos animales
y registro actual del dispositivo. El bloque reutiliza el mismo proyecto
Firebase y el registro de instalaciones de transferencias. Con
`TRANSFER_PUSH_ENABLED=true`, agregar `GENEALOGY_PUSH_FROM` en UTC
ISO 8601 con milisegundos para incorporar solo las solicitudes nuevas desde
ese instante. Si se omite, la campanita sigue disponible. El valor de
`TRANSFER_PUSH_FROM` sigue aplicando a transferencias.

El payload `data` lleva cuatro cadenas: `schemaVersion: "1"`,
`type: "ANIMAL_GENEALOGY_REQUEST_RECEIVED"`, `notificationId` y
`genealogyRequestId`. Flutter debe crear el canal Android
`animal_genealogy` antes de habilitar el push y usar el mismo registro FCM
en iOS. En el dispositivo, verificar recepción en segundo plano y apertura
de la solicitud con la cuenta receptora. Probar también el rechazo, la
apertura tras vencimiento y la convivencia con los avisos de transferencias.

### Preparación en AWS y Lightsail antes de la prueba integrada

1. En S3, abrir las propiedades del bucket existente
   `animal-record-profile-pictures` en `us-east-1`. Confirmar versionado y
   Object Lock para conservar las versiones copiadas durante el traspaso.
   La retención del traspaso se pasa desde Lightsail por
   `TRANSFER_S3_RETENTION_UNTIL` y debe seguir vigente. El modo es
   `TRANSFER_ACCEPTANCE_MODE=direct-s3`. La identidad AWS actual del
   backend necesita leer objetos y versiones, escribir y usar la retención
   en ambos prefijos. Reutilizar la configuración del traspaso.
   [Guía de operación](./application-map.md#activación-del-primer-traspaso-en-lightsail).
2. Revisar la política vigente en **S3 → Permisos → Política de bucket**.
   Si aún existe una concesión pública que alcanza la genealogía y falta
   una denegación que cubra estos recursos, guardar la política actual y
   agregar esta regla al arreglo `Statement`. La regla cubre las fotos
   activas y las archivadas. Los enlaces firmados conservan los permisos
   de la identidad del backend y las demás rutas siguen con su política
   actual. Si el histórico completo ya está protegido, la nueva regla
   puede limitarse al primer recurso.

   ```json
   {
     "Sid": "DenyAnonymousGenealogyPhotoRead",
     "Effect": "Deny",
     "Principal": "*",
     "Action": ["s3:GetObject", "s3:GetObjectVersion"],
     "Resource": [
       "arn:aws:s3:::animal-record-profile-pictures/users/*/animals/*/genealogy/*",
       "arn:aws:s3:::animal-record-profile-pictures/users/*/animals/*/ownership-archives/*/genealogy/*"
     ],
     "Condition": { "StringEquals": { "aws:PrincipalAccount": "anonymous" } }
   }
   ```

3. En Lightsail, abrir `nano ~/docker-compose.yml`. En
   `services.app.environment`, conservar la configuración existente de
   Firebase, `TRANSFER_PUSH_ENABLED=true` y el corte de transferencias.
   Agregar `- GENEALOGY_PUSH_FROM=<fecha UTC de inicio del piloto>` usando
   el formato UTC con milisegundos. Puede quedar configurado antes de la
   prueba con una fecha futura acordada. Si la prueba va a comenzar en ese
   momento, obtener el valor con `date -u +%Y-%m-%dT%H:%M:%S.000Z`.
   Recrear solo `app` desde el directorio del Compose.

   ```bash
   cd ~
   sudo docker compose --compatibility config --quiet &&
   sudo docker compose --compatibility up -d --no-deps app
   ```

4. Confirmar el corte efectivo y el arranque. El comando lee solo esa
   variable y eventos conocidos del backend.

   ```bash
   sudo docker compose --compatibility exec -T app printenv GENEALOGY_PUSH_FROM
   sudo docker logs ubuntu_app_1 2>&1 | grep -E '(animal-genealogy|registered-genealogy|genealogy-requests)-storage-(prepared|preparation-failed)|genealogy-push-configuration-invalid|transfer-(push|acceptance)-(mounted|disabled)'
   ```

La primera prueba de Flutter usa una compilación que admite la campanita
mixta, vincula el aviso a la solicitud y crea el canal Android
`animal_genealogy`. Crear una solicitud entre dos cuentas después del
corte. Validar la campanita, el push con la app en segundo plano y la
aceptación desde el aviso. Probar las fotos con un pariente manual y un
traspaso real de prueba. El GET anónimo de cada foto existente debe dar
403. El propietario vigente puede solicitar un enlace a la foto activa y
el dueño del período cerrado puede solicitar el del histórico. Probar
también que una cuenta ajena no pueda obtener esos enlaces mediante la API.

## Qué pasa cuando se transfiere un animal

| Situación | Comportamiento |
| --- | --- |
| Vínculo confirmado entre animales registrados | Sigue asociado a los IDs estables de ambos animales. El nuevo dueño ve el árbol vigente y el parentesco aprobado queda visible desde ambos lados. |
| Pariente manual del animal transferido | El registro y su foto acompañan la genealogía del animal al nuevo dueño. Solo se transfieren datos del pariente, sin información privada de la cuenta anterior. |
| Solicitud pendiente y cambia uno de los dueños | Cierra por cambio de propietario. El nuevo dueño puede iniciar otra. |
| Transferencia pendiente, rechazada o vencida | Mientras no cambie la propiedad, se conserva la solicitud de parentesco y su plazo. Durante una reserva de aceptación se respetan los bloqueos de escritura y se vuelve a consultar el estado. |
| Dueño anterior | Accede desde su ficha histórica a una copia de solo lectura del árbol tal como era al transferir ese animal. La copia permanece fija aunque después agreguen parientes, editen datos o cambien fotos. |

Vincular la copia al período de propiedad que se cierra para **cada animal**
y usar el corte de captura de su transferencia aceptada bajo la reserva.
Guardar los vínculos confirmados y los datos visibles autorizados en el árbol
para ese tutor en el corte. Las relaciones y las fotos del histórico deben
resolverse desde la copia y desde versiones preservadas del archivo. Así, si
B amplía el árbol después de recibir al animal de A y luego lo transfiere a
C, A conserva su corte, B recibe su propia copia y C administra el árbol
vigente. Un retorno posterior a A le devuelve el acceso al árbol activo como
dueño actual y conserva su copia anterior asociada a su primer período.

Guardar los dueños y las versiones de propiedad de ambos animales al crear la
solicitud. Al aceptar o enviar el push, revalidar esas versiones y el estado
actual. Coordinar las escrituras con el control de propiedad y la reserva de
transferencia, de modo que el resultado se produzca antes del cambio de dueño o
se rechace por versión obsoleta. El coordinador actual autoriza un único actor
propietario para todas las escrituras en una operación. Reutilizar sus
invariantes y acordar cómo aplicar el control entre dos tutores sin otorgar
permisos generales sobre la ficha del otro. Una solicitud genealógica
pendiente nunca reserva el animal para transferencias.

Un vínculo confirmado y un cambio de dueño son eventos independientes. La
transferencia sigue trabajando con la misma identidad del animal y con las
reglas actuales de captura, escritura e histórico. Para fotos manuales,
resolver el acceso del árbol activo con la propiedad vigente y el de la
copia con los permisos del período archivado. Diseñar la preparación de
versiones antes de habilitar genealogía y verificar si puede reutilizar el
flujo de copia existente. Abrir el histórico no concede permisos para
consultar la ficha activa de otro tutor.

## Entregas del backend

1. **Árbol y registro manual.** Módulo hexagonal con casos de uso, puertos,
   persistencia, proyección autorizada y validaciones. Guardar relaciones
   aparte del animal y del historial de nombres. Preparar de forma aditiva las
   colecciones e índices requeridos al iniciar el backend con la conexión Mongo
   existente, independientemente del estado de push. Cubrir árbol vacío,
   extensión manual, fechas, permisos, recíprocos y ciclos.
2. **Solicitudes y campanita.** Sobre la búsqueda exacta de código y el
   vínculo registrado ya disponibles, agregar los casos de enviar, consultar,
   aceptar, rechazar, cancelar y vencer. Usar
   idempotencia, control de versión, plazo en UTC, índices y procesamiento
   acotado en el mismo backend. Coordinar las escrituras con las versiones
   de propiedad antes de habilitar decisiones. Guardar decisión, vínculo y
   avisos juntos cuando corresponda. Añadir una referencia tipada a la
   solicitud en el modelo común y conservar los avisos y payloads de
   transferencia.
3. **Push e integración con transferencias.** Extender el proveedor FCM
   existente con un tipo explícito para la solicitud recibida y una
   comprobación de vigencia y destinatario. Abrir el detalle con la sesión
   actual antes de habilitar acciones. Validar cambio de cualquiera de los
   dueños antes de responder y aceptación simultánea. Verificar A → B → C y
   retorno a A, incluida la preservación de altas, ediciones, retiros y fotos
   del árbol en cada corte. Habilitar genealogía con la copia histórica
   integrada. Entregar el contrato a Flutter al cerrar la API y probar la
   campanita y el push con el equipo móvil.

## Ramas con segundo progenitor por completar

El backend genera el `id` de cada rama. Flutter usa ese valor como
`familyBranchId` en las rutas de la rama. El árbol activa el círculo azul
si `partner` es `null` y el lugar está libre. La forma de la rama es
`{ id, root, partner, children, revision, pendingPartner? }`. Cada integrante tiene
`{ id, type, name, code?, birthDate? }`. Los tipos son `MANUAL` y `REGISTERED`.
El backend incluye la fecha si existe para los integrantes registrados de
la rama y conserva la fecha registrada en los nuevos cortes de transferencia.

| Acción | Contrato HTTP |
| --- | --- |
| Abrir una rama nueva desde la raíz | `POST /animals/{animalId}/genealogy/family-branches` con `{ child }`. Enviar `{}` para crear una rama sin crías. |
| Usar el «+» de la pareja | `POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/children` con los datos de la cría. |
| Completar el círculo azul | `POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner` con los datos de la pareja. Admite formulario o animal registrado del mismo tutor. |
| Solicitar completar el círculo azul a otro tutor | `POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner-requests` con `{ candidateAnimalId }`. |
| Volver a abrir el árbol | `GET /animals/{animalId}/genealogy/family-branches` devuelve `{ items, nextCursor? }`. Admite `limit` y `cursor`. |
| Abrir el árbol histórico | `GET /animal-ownership-history/{periodId}/genealogy/family-branches` devuelve las ramas capturadas al terminar el período de propiedad. |

Para una referencia registrada enviar `{ type: "REGISTERED", animalId }`.
Para una manual enviar `{ type: "MANUAL", details: { name, sex?, birthDate?, isAlive?, deathDate? } }`.
Las escrituras usan `Idempotency-Key` UUID. Devuelven 201 y la rama al
guardar, y 200 con el resultado original al repetir la misma intención.
Si dos escrituras compiten por el lugar de pareja o cambió la revisión, la
respuesta 409 indica que se debe volver a leer la rama. Los animales
registrados afectados deben pertenecer al tutor que realiza el cambio.

Abrir una rama con la primera cría, guardar el pariente manual y crear los
vínculos registrados son operaciones transaccionales. Completar una rama
agrega el segundo vínculo de cada cría de esa rama. Si uno de los nodos es
manual, la relación se representa en la rama y en el árbol manual de origen.
Los integrantes registrados pueden leer la misma rama desde su ficha
autorizada. Los flujos existentes con `familyPartnerId` siguen en sus rutas.
Mongo prepara las colecciones de ramas e idempotencia al arrancar.

### Aprobar una cría de una pareja confirmada

Para una pareja ya confirmada, cualquiera de sus tutores puede proponer una
cría manual o registrada desde su propio animal. Si la cría pertenece a
otro tutor, el backend pide su aprobación y la de la pareja si corresponde,
en paralelo. Cada cuenta externa recibe una sola invitación en campanita y
push cuando este está habilitado. Cuando todos aprueban, el backend guarda
la cría y sus vínculos parentales en la misma transacción. Un rechazo cierra
la propuesta y comunica el resultado a los participantes. La rama conserva
la pareja y las crías ya confirmadas. Cancelar, vencer o cambiar el tutor de
cualquiera de los animales registrados también impide crear los vínculos.

- `POST /animals/{animalId}/genealogy/family-child-requests` usa el Bearer
  del tutor del `animalId` e `Idempotency-Key` UUID. El cuerpo lleva
  `{ familyBranchId, child }`. Para una pareja confirmada mediante un
  vínculo `PARTNER` anterior a las ramas, enviar `partnerAnimalId` en lugar
  de `familyBranchId`. En ese caso, la rama se crea o reutiliza al aceptar.
- `child` admite `{ type: "REGISTERED", animalId }` o
  `{ type: "MANUAL", details: { name, sex?, birthDate?, isAlive?, deathDate? } }`.
  La respuesta es la solicitud con `id`, `status` y
  `familyChild: { familyBranchId, child }`. Un 200 al reintentar devuelve el
  estado vigente con el mismo ID. Usar `familyChild` en Flutter para mostrar la
  cría propuesta y los dos progenitores de la solicitud.
- Una propuesta con cría registrada de otra cuenta devuelve además
  `familyChild.approvals: { required, accepted, canDecide, viewerDecision? }`.
  Mostrar los botones según `canDecide`. La primera aceptación puede devolver
  `200` con `status: "PENDING"` y `viewerDecision: "ACCEPT"`. En ese caso
  mostrar «Pendiente de la otra aprobación». La solicitud comparte el mismo
  ID entre los participantes. `viewerDecision` muestra solo la decisión de
  la cuenta en sesión.
- Se reutilizan el detalle, `POST /animal-genealogy/requests/{id}/decision`
  con `ACCEPT` o `REJECT` y la cancelación del emisor. Ante `ACCEPTED`,
  refrescar las ramas del animal. Para una cría manual, su `treeAnimalId`
  identifica el árbol donde se guardó el formulario.

### Completar el segundo progenitor entre tutores

El dueño del animal raíz envía `POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner-requests`
con el Bearer, `Idempotency-Key` UUID y `{ candidateAnimalId }`. La rama debe
tener el lugar libre, el candidato debe pertenecer a otro tutor y las crías
registradas de esa rama deben pertenecer al solicitante.

- Se crea una solicitud `PENDING` y se reserva el lugar en la misma transacción
  que guarda los avisos de campanita y outbox de push. La respuesta incluye
  `id`, `status` y `familyPartner: { familyBranchId, children }`. El animal
  `target` es el candidato y la lista `children` muestra la propuesta exacta.
- La lectura activa mantiene `partner: null` y devuelve
  `pendingPartner: { requestId, candidate, expiresAt }` mientras espera
  una decisión. Se preservan las crías existentes. Los cambios de la rama
  quedan bloqueados durante la solicitud para preservar lo que se aprueba.
- El otro tutor acepta o rechaza con `POST /animal-genealogy/requests/{id}/decision`.
  Al aceptar se confirma el segundo progenitor y sus vínculos con todas las
  crías de esa rama en una transacción. Repetir la misma solicitud o decisión
  devuelve el estado guardado con el mismo ID.
- Rechazar, cancelar, vencer o transferir un animal de la propuesta libera
  el lugar. El histórico conserva solo las relaciones confirmadas al cierre
  del período, junto con la rama y las crías que ya estaban guardadas.

Si alguna cría registrada pertenece a un tercer tutor, queda por acordar su
participación.

### Retirar un pariente manual

`DELETE /animals/{animalId}/genealogy/manual-relatives/{relativeId}` requiere
la sesión del tutor actual del árbol donde se guardó el registro manual. Para
un nodo de una rama que trae `treeAnimalId`, usar ese valor como `animalId`.
La respuesta es **204** sin cuerpo, también al repetir un retiro aplicado.
Al recibirla, refrescar el árbol manual y las ramas de la pantalla.

- Al retirar una cría manual, sus progenitores, sus hermanos y las otras
  ramas se conservan. Si era la última cría, se conserva la rama.
- Al retirar la pareja manual de una rama, `partner` pasa a `null` y
  conserva el mismo `familyBranchId` y las crías. Las crías manuales de
  esa pareja mantienen el vínculo con el progenitor que queda. Las
  relaciones manuales añadidas antes de las ramas persistentes conservan
  ese vínculo cuando su pareja se puede identificar con certeza.
- Si la rama espera la decisión de un progenitor, primero resolver o
  cancelar la solicitud. Si otro nodo depende del pariente y el servidor
  no puede conservar el vínculo, responde **409** y no aplica cambios.
  También responde **409** si la transferencia tiene el animal reservado.
- El pariente retirado deja de aparecer en el árbol activo y su ruta
  activa de foto responde **404**. Los cortes existentes conservan el
  estado y las fotos archivadas al momento de publicarse. El backend
  conserva la marca de retiro para que un reintento de la creación
  original no vuelva a insertar el pariente.

Para agregar un segundo progenitor a una rama que quedó abierta, reutilizar
`POST .../family-branches/{familyBranchId}/partner` cuando el animal registrado
pertenece al mismo tutor o la [solicitud al otro tutor](#completar-el-segundo-progenitor-entre-tutores)
cuando pertenece a otra cuenta. Esta solicitud muestra las crías de la
rama y mantiene el lugar pendiente hasta recibir aprobación. Para sustituir
una pareja manual de esa rama, usar el siguiente flujo.

### Sustituir una pareja manual por un animal registrado

1. Retirar la pareja manual con el DELETE anterior y conservar el
   `familyBranchId` devuelto al consultar la rama. El lugar queda libre y
   las crías existentes siguen con su progenitor confirmado.
2. Buscar al animal por código de Animal Record. Si pertenece a otro
   tutor, llamar a
   `POST /animals/{animalId}/genealogy/family-branches/{familyBranchId}/partner-requests`
   con `Idempotency-Key` UUID y el cuerpo
   `{ "candidateAnimalId": "<uuid>", "inviteChildrenSeparately": true }`.
   La respuesta lleva `familyPartner.inviteChildrenSeparately: true` y las
   crías de la rama. El otro tutor recibe la solicitud en la campanita y
   por push si está configurado. Si el animal es del mismo tutor, usar el
   alta directa del segundo progenitor.
3. Usar la ruta de decisión habitual. Al aceptar el lugar, el backend
   genera una invitación por cada cría, sea manual o registrada. La
   respuesta de la solicitud aceptada incluye
   `familyPartner.childRequestIds` en el mismo orden de
   `familyPartner.children`. Cada invitación tiene su propia notificación,
   `familyChild.child` y `familyChild.partnerRequestId`. Repetir la decisión
   devuelve los mismos IDs.
4. El tutor receptor decide cada invitación de forma independiente con
   `POST /animal-genealogy/requests/{id}/decision`. Aceptar agrega al nuevo
   progenitor únicamente en `children[].parentIds` de esa cría y
   conserva el ID y la foto del registro manual. Rechazar, cancelar
   o vencer deja sus vínculos previos. Un cambio de propiedad invalida
   las invitaciones pendientes que involucren al animal transferido.

Si se rechaza la solicitud inicial, no se generan invitaciones. Si una
cría ya tiene una invitación para ese mismo vínculo, resolverla antes de
reintentar la aprobación inicial. La modalidad por cría es optativa en
la API para que los flujos anteriores de completar un lugar sigan usando
su confirmación conjunta. Aplica a ramas persistentes con `familyBranchId`.
Las crías registradas de la rama deben pertenecer al tutor solicitante.

### Desvincular animales registrados

`DELETE /animals/{animalId}/genealogy/registered-links/{relativeAnimalId}?relationship=CHILD`
requiere el Bearer del tutor de `animalId`. Enviar el UUID del otro animal
en `relativeAnimalId` y el tipo desde la perspectiva de la raíz. Usar el
`relationship` devuelto por la vista de vínculos o `PARTNER` cuando la pareja
proviene de una rama. Por ejemplo, enviar `CHILD` desde el progenitor o
`MOTHER` desde su cría para retirar la misma relación. Cualquiera de los
tutores puede retirar el vínculo desde su propio animal. Devuelve **204**
sin cuerpo, también si el vínculo ya estaba ausente.

- Al retirar el vínculo de pareja, una rama con crías conserva el
  `familyBranchId`, los dos progenitores y las crías, con
  `partnershipEnded: true`. Mostrar a los progenitores por sus relaciones
  con las crías y ocultar las acciones de agregar a esa pareja. Una rama
  vacía vuelve a mostrar el lugar libre. La pareja retirada deja de
  habilitar la exploración directa entre esos animales. Si comparten una
  cría registrada, los vínculos de esa cría siguen disponibles.
- Al retirar un vínculo parental, se conserva el otro progenitor y
  `children[].parentIds` contiene solo los progenitores que siguen
  vinculados a esa cría. Cuando el campo está ausente, aplicar la
  representación habitual de la rama. Si queda sin progenitores en esa
  rama, sale de ella y sigue registrado en Animal Record.
- Refrescar el árbol y la lista de vínculos tras el **204**. La raíz ajena
  devuelve **403**. Un traspaso en curso que reserve a cualquiera de los
  dos animales o una rama que espere confirmar a un progenitor puede
  devolver **409**. Al terminar la pareja, una solicitud pendiente
  para agregarle una cría ya no se puede aceptar con el vínculo anterior.
  Los cortes históricos se siguen consultando por período de propiedad.

## Decisiones para confirmar

- Consentimiento de crías de otros tutores al completar un segundo progenitor
  en una rama abierta.
- Hermandad explícita sin copiar progenitores.
- Tratamiento del aviso asociado a solicitudes cerradas por cambio de
  propietario.
- Confirmar la obligatoriedad de los datos manuales y las restricciones de
  parentesco por especie o edad.
