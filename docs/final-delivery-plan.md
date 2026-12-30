# Última entrega: plan y seguimiento

Inicio: 2026-10-25. Este documento organiza planificación, decisiones y ejecución.
Una tarea propuesta no representa funcionalidad implementada.

## Punto de reanudación actual

Actualizado 2026-12-30. Consultar el detalle técnico enlazado para decisiones o
evidencia que no figuren aquí.

- **Privacidad y términos, 2026-12-30.** Base `f556286` en
  `fix/genealogy-branch-parent-approvals`. `GET /privacidad` sirve el HTML
  entregado, con solicitud por correo. El flujo de eliminación en la app
  queda aplazado. Pasaron compilación, lint, ocho pruebas de la ficha y
  la comprobación HTTP del HTML original y sus 11 enlaces internos.
  **Siguiente.** Desplegar la imagen, habilitar la ruta en el proxy del QR
  y comprobar el enlace público antes de usarlo en las tiendas.
  [Despliegue](./deployment-contact-animal-sharing.md#subdominio-y-https) ·
  [Flutter](./frontend-contact-animal-sharing.md#privacidad-y-términos).

- **Agenda, vencimiento y ficha pública, 2026-12-24.** Base `1dadd30` en
  `fix/genealogy-branch-parent-approvals`. Agenda sincroniza las próximas
  dosis por origen, conserva los eventos sin aviso y migra registros vigentes
  por lotes. Si una transferencia bloquea un animal, la migración revierte
  el lote de ese registro y lo reintenta después. La edición se hace en el
  registro médico. Las solicitudes nuevas
  vencen tras 120 horas UTC. Se conservan los plazos previos y la campanita
  del emisor. La ficha compartida muestra años y meses desde los 12 meses.
  Pasaron compilación, chequeo de tipos, 278 pruebas focalizadas y 55
  integraciones con Mongo local. **Siguiente.** Validar en QA la migración,
  el push de Agenda y las dos cuentas de una transferencia vencida. La
  edición bidireccional y la regularización de solicitudes sin fecha
  requieren acuerdo. [Guía de Flutter](./frontend-calendar-dose-and-transfer-expiry.md).

- **Push de decisiones de genealogía y vínculo de hermanos, 2026-12-20.**
  Base `d57c790` en `fix/genealogy-branch-parent-approvals`. Los avisos de
  aceptación y rechazo que recibe el solicitante se encolan en la misma
  transacción que resuelve la solicitud. El vínculo directo entre hermanos
  registrados usa `ANIMAL_GENEALOGY_LINK_ADDED`. Los avisos de hermanos
  llevan el parentesco y los nombres de los animales; el push reutiliza el
  contenido del aviso. FCM queda correlacionado por UUID sin registrar tokens.
  Pasaron compilación, ESLint y regresiones focalizadas con almacenamiento
  y transporte simulados. **Siguiente.** Probar una aceptación, un rechazo
  y un vínculo directo en QA con `GENEALOGY_PUSH_FROM` vigente. Confirmar
  el envío y la apertura en Android e iOS.
  [Cambios para Flutter](./frontend-genealogy-sibling-push.md).

- **Push de transferencia mixta y lectura de avisos, 2026-12-20.** Base
  `8fe5bd1` en `fix/genealogy-branch-parent-approvals`. Al finalizar una
  transferencia en `PARTIALLY_ACCEPTED`, la misma transacción encola el
  aviso `ANIMAL_TRANSFER_MIXED_RESULT` del emisor con su UUID de campanita.
  El ejecutor comprueba el resultado final y el emisor, y usa el canal
  `animal_transfers`. Lista y detalle exponen `readAt: null` si el aviso sigue
  sin leer, incluidos registros antiguos. Pasaron compilación, pruebas de
  bandeja y FCM simulado, chequeo de tipos e integraciones de aceptación con
  MongoDB local, incluido el reintento sin duplicados. **Siguiente.** Probar
  un lote mixto nuevo con dos cuentas y entrega real de FCM en QA.
  [Cambios para Flutter](./frontend-transfer-mixed-push-read-at.md).

- **Foto del animal y razas de bovino, 2026-12-19.** Base `194c992` en
  `fix/genealogy-branch-parent-approvals`. El `DELETE` de la foto actual
  devuelve `204` y el `PATCH` vacío previo sigue vigente. Ambas rutas
  requieren que la cuenta pueda editar el animal. La referencia se quita de
  forma condicional. La limpieza en S3 se encola en la misma transacción y
  conserva los objetos referenciados por el expediente histórico. El seeder
  completa propósitos faltantes de razas bovinas guardadas y mantiene sus IDs.
  Se validaron el catálogo, la compatibilidad HTTP, el borrado condicional,
  el reintento con S3 simulado y las integraciones de transferencia y ficha
  pública con Mongo local. La suite general reportó fallos. Se reprodujeron
  en la base los de rechazo de transferencia y análisis de documentos, y
  las pruebas de aceptación corregidas para este bloque pasaron al repetirlas.
  **Siguiente.** Tras desplegar en QA, comprobar la
  limpieza con el bucket de QA y refrescar la caché de razas al validar Flutter.
  [Guía para Flutter](./frontend-animal-photo-and-bovine-breeds.md).

- **Desparasitación mixta, 2026-12-18.** Base `80a68b4` en
  `fix/genealogy-branch-parent-approvals`. El catálogo siembra al arrancar
  cinco productos `MIXED` con UUID propios y conserva los catálogos
  anteriores. Vigente devuelve `mixed`. Alta, edición, baja y traspaso usan
  las mismas reglas del módulo. Pasaron compilación, ESLint, chequeo de tipos
  y las integraciones de Desparasitación y Peso con Mongo local. Se verificaron
  catálogo filtrado y completo, seeder repetido, productos inactivos o de otro
  tipo, cambio de tipo, vigencia tras la baja, certificado histórico y aviso
  al nuevo tutor. **Siguiente.** Después del despliegue, comprobar el catálogo,
  la tarjeta Mixta y la carga con etiqueta desde Flutter.
  [Contrato Flutter](./frontend-animal-deworming.md#desparasitación-mixta).

- **Bandeja, genealogía manual y desparasitación, 2026-12-18.** Base
  `26c6c79` en `fix/genealogy-branch-parent-approvals`. La bandeja permite
  revertir lectura y retirar un aviso por destinatario. Las decisiones
  totales de transferencia encolan push al emisor en la misma transacción.
  Se comprobó el vínculo independiente `SIBLING` y se añadió el rango de
  edad manual en altas, ediciones y ramas compartidas. Desparasitación
  limita la edición a 48 horas y permite retirar el certificado por versión.
  Sus recordatorios pendientes se invalidan y el peso se conserva.
  Pasaron compilación, ESLint, 285 pruebas focalizadas y 47 pruebas del
  flujo de transferencias con MongoDB local, más las integraciones de
  aceptación y desparasitación. **Siguiente.** Validar en QA con Flutter y
  dos dispositivos. Las acciones por grupo quedan pendientes de decisión de
  producto.
  [Bandeja y push](./frontend-notification-inbox-actions.md) ·
  [Genealogía](./frontend-genealogy-integration.md#fecha-y-ficha-de-parientes-manuales) ·
  [Desparasitación](./frontend-animal-deworming.md#plazo-de-edición-y-eliminación).

- **Diseño móvil de la ficha pública, 2026-12-17.** Base `dab9c1f` en
  `fix/genealogy-branch-parent-approvals`. El encabezado muestra la marca de
  agua completa en su proporción original, con espacio reservado y área
  segura superior. La ficha y su pie usan el mismo degradado diagonal.
  Pasaron compilación, ESLint, las pruebas HTTP de la ficha y la emulación
  en Chrome con alturas variables, áreas seguras, orientación horizontal y
  fichas cortas y largas. **Siguiente.** Comprobar en Safari de iOS y Chrome
  de Android, incluida la apertura desde WhatsApp tras el despliegue.
  [Validación móvil](./deployment-contact-animal-sharing.md#revisar-el-diseño-móvil-de-la-ficha).

- **Peso de Desparasitación en el historial, 2026-12-17.** Base `f76f502`
  en `fix/genealogy-branch-parent-approvals`. El alta admite peso opcional y,
  cuando se informa, guarda una medición `DEWORMING` con la fecha de
  aplicación en la misma transacción. El historial deduplica por animal y
  certificado, mantiene el peso actual por fecha e incluye el origen en XLSX.
  Editar el certificado y corregir una medición son operaciones independientes.
  Pasaron compilación, ESLint, el chequeo de tipos de integración y las
  pruebas HTTP con MongoDB local de Desparasitación y Peso, incluidos
  reintentos, reversión, alta sin peso y consulta después del traspaso.
  **Siguiente.** En QA, guardar una aplicación con peso en lb y verificar
  la medición por fecha y su origen en Flutter.
  [Contrato Flutter](./frontend-animal-deworming.md#peso-en-el-historial-del-animal).

- **Especie, nacimiento y edad aproximada en Buscar ID, 2026-12-17.** Base `ca5f9c2` en
  `fix/genealogy-branch-parent-approvals`. La búsqueda exacta y por prefijo
  devuelve `species` canónica y `birthDate` civil cuando se conoce, incluso
  para candidatos de otro tutor. Si el nacimiento es desconocido, expone los
  límites guardados de la edad aproximada en meses y reconoce los registros
  anteriores que tienen solo el rango.
  Las altas y las aprobaciones validan a los animales registrados del
  vínculo o proceso de rama. Ante una especie distinta o desconocida
  devuelven 409 sin aplicar cambios parciales. Pasaron la compilación,
  ESLint sobre los archivos modificados y las 180 pruebas de Genealogía,
  incluidas las aprobaciones agrupadas y los casos de fecha, rango en cero
  y registros anteriores con Mongo simulado.
  **Siguiente.** Tras desplegar en QA, buscar un candidato de otro tutor
  por ambos métodos y validar la fecha o el rango, el filtro y el mensaje en Flutter.
  [Contrato Flutter](./frontend-genealogy-species-birth-date.md).

- **Reparto de citas de Agenda durante el traspaso, 2026-12-10.** Base
  `24d6587` en `fix/genealogy-branch-parent-approvals`. En la transacción del
  cambio de dueño, se copian las citas que aún no han terminado y se retira
  la asociación transferida del original. La cita compartida conserva sus
  demás animales y el original individual se retira junto con sus avisos
  pendientes. Las lecturas filtran los eventos anteriores que aún no terminan
  y quedaron con asociaciones vencidas en su totalidad. Pasaron compilación,
  ESLint, 60 pruebas de Agenda y avisos, y la integración local con MongoDB
  para la copia de cinco de diez animales, la cita individual en curso, el
  rollback y los reintentos.
  **Siguiente.** Validar tras desplegar con una cita compartida y una
  individual; identificar el traspaso reportado si requiere recuperar
  copias que faltan. [Guía de Flutter](./frontend-calendar-transfer-events.md).

- **Sexo en las lecturas de Genealogía, 2026-12-10.** Base `ded6387` en
  `fix/genealogy-branch-parent-approvals`. La ficha conectada, los vínculos
  registrados, los miembros de ramas y la búsqueda por código muestran el
  sexo del animal consultado como `MALE`, `FEMALE` o `null`. Se reconocen
  `Macho` y `Hembra` de registros anteriores. Pasaron compilación, ESLint y
  las 165 pruebas de Genealogía, con cobertura entre tutores distintos.
  **Siguiente.** Tras desplegar en pruebas, volver a abrir las fichas del
  progenitor y la cría del reporte.
  [Contrato Flutter](./frontend-genealogy-sibling-detail.md#sexo-del-familiar).

- **Edad aproximada en la ficha conectada, 2026-12-10.** Base `e414c6d` en
  `fix/genealogy-branch-parent-approvals`. `connected` proyecta los meses
  guardados en el bloque `animal` con `birthDate: null` y
  `unknownBirthDate: true`. La lectura también reconoce un rango guardado
  en un registro sin fecha ni indicador. La prueba entre hermanos cubre
  ambos caminos y un límite de cero meses. Pasaron compilación, ESLint,
  las 164 pruebas de Genealogía y la repetición de las 79 del flujo registrado.
  **Siguiente.** Comprobar la visualización del rango desde la ficha de un
  hermano en el entorno de pruebas.
  [Contrato Flutter](./frontend-genealogy-sibling-detail.md#edad-aproximada).

- **Lectura entre hermanos y ficha pública del QR, 2026-12-10.**
  Base `84cbdbb` en `fix/genealogy-branch-parent-approvals`. La lectura
  directa entre hermanos verifica un progenitor confirmado en común.
  El nombre autorizado del tutor se entrega como `ownerName` en el nodo
  registrado y se respeta la restricción del período anterior. Pasaron las
  pruebas HTTP de Genealogía y compartir, con un caso simulado de `AR-C072`.
  La ficha web reproduce el diseño de dos tarjetas del mockup con fuentes,
  degradado, marca y siluetas empaquetados en `/a/assets/`. Conserva los
  permisos del QR y el proxy de foto. Chrome a 375 px comprobó los recursos
  y la silueta al fallar la imagen.
  **Siguiente.** Tras desplegar en pruebas, abrir un QR real con foto y
  validar `AR-C072` con los UUID y las cuentas del reporte.
  [Flutter](./frontend-genealogy-sibling-detail.md) · [Despliegue QR](./deployment-contact-animal-sharing.md).

- **Alta manual del segundo progenitor para toda la rama, 2026-12-10.**
  Base `71dd1ea` en `fix/genealogy-branch-parent-approvals`. El alta con
  `childAnimalId` incluye todas las crías elegibles. Si participa una sola
  cuenta, confirma directamente. Con otros tutores, se abre el proceso de
  aprobaciones por cría. La última aprobación guarda una ficha manual,
  confirma la pareja y las filiaciones y avisa una vez a cada tutor afectado.
  El rechazo, la cancelación, el vencimiento y el traspaso liberan la rama
  sin confirmar la propuesta. Pasaron compilación, ESLint y 211 pruebas
  de Genealogía y notificaciones, incluido el flujo por ID.
  **Siguiente.** Verificar en Flutter la diferenciación de `partner` y
  `pendingPartner`, la campanita y la recarga desde varias crías.
  [Guía del alta manual](./frontend-genealogy-create-manual-parent.md#completar-desde-pareja-1-o-prog-2).

- **Retiro de un progenitor desde la cría, 2026-12-10.** Base `2dcc5b0`
  en `fix/genealogy-branch-parent-approvals`. Si la cría tiene confirmados
  a ambos progenitores de la rama, `relationship=PARENT` separa a la pareja
  y retira esa filiación en todas sus crías comunes. Conserva fichas, IDs y
  relaciones ajenas, y genera un aviso por tutor afectado. Un progenitor
  manual que permanece conserva su ficha y foto con referencia al árbol de
  origen. Pasaron compilación, ESLint y 156 pruebas de Genealogía. La revisión
  amplia de Transferencias y notificaciones reprodujo cuatro fallos también
  en `2dcc5b0`, en expectativas estáticas de las pruebas.
  **Siguiente.** Verificar tras desplegar en pruebas la recarga desde cada
  ficha de la familia y los avisos. [Guía para Flutter](./frontend-genealogy-remove-parent-from-child.md).

- **Progenitor faltante por rama, 2026-12-09.** Base `8c09176` de
  `origin/main` en `fix/genealogy-branch-parent-approvals`. El flujo por ID
  incluye todas las crías elegibles, conserva una solicitud por cría y
  publica el mismo progreso en los árboles participantes. La última
  aprobación confirma la filiación del grupo. Rechazar, cancelar, vencer
  o transferir un integrante libera la propuesta y conserva la filiación
  previa. Siguen disponibles las rutas y las solicitudes anteriores.
  Pasaron compilación, ESLint y 150 pruebas de Genealogía, con cobertura
  HTTP sobre Mongo simulado para dos y cinco crías, avisos por tutor,
  reintentos y cierre del proceso.
  **Siguiente.** Integrar `pendingPartner.process` y probar los avisos y
  la recarga desde Flutter tras desplegar. [Guía de este cambio](./frontend-genealogy-branch-parent-approvals.md).

- **Permisos por QR de animal, 2026-12-09.** Base `4ed98f0` de `origin/main`
  en `fix/animal-qr-contact-visibility`. Cada combinación de celular y correo
  tiene su URL. Los enlaces ya emitidos conservan sus permisos y los QR de
  la versión anterior muestran la ficha sin contacto. Revocar el enlace o
  completar un traspaso desactiva todas las variantes del período.
  Pasaron compilación, ESLint y nueve pruebas con MongoDB local.
  **Siguiente.** Flutter debe usar la URL devuelta por `PUT` en todas sus
  acciones de Compartir y probar dos QR distintos tras el despliegue.
  [Contrato Flutter](./frontend-contact-animal-sharing.md#compartir-animal).

- **Correo visible en Contáctanos, 2026-12-09.** Base `65e2698` de `origin/main`
  en `fix/support-contact-email-body`. El mensaje incluye `Correo: …` para
  cuentas de correo y SSO con dirección registrada, conservando `Reply-To`.
  El caso de celular mantiene su línea de contacto y Flutter sigue enviando
  `message`. Pasaron compilación, ESLint y dos pruebas del correo con SMTP
  simulado. La suite existente `user-email-optional` falla al compilar por un
  fixture que omite campos requeridos de `UserPrimitiveType`.
  **Siguiente.** Tras desplegar, enviar mensajes nuevos con cuentas de correo,
  SSO y celular y comprobar el buzón. [Guía Flutter](./frontend-contact-animal-sharing.md#contáctanos).

- **Contáctanos y ficha por QR, 2026-12-09.** Base `b0708ff` de `origin/main`
  en `feature/contact-animal-sharing`. Contáctanos reutiliza SMTP y elige el
  contacto según el método de registro. La ficha HTML muestra el nombre del
  tutor y sus datos de contacto habilitados. La primera entrega usaba un QR
  por período de propiedad. La revisión posterior asigna una URL por selección.
  Los diagnósticos quedan pendientes de confirmación. Pasaron compilación,
  ESLint, arranque del backend completo, 73 pruebas de regresión y 12 con
  Mongo local. La prueba HTTP usa dobles de SMTP y S3.
  En Lightsail se configuraron el buzón de soporte y el origen del QR en
  `https://animalrecord.app`. El formulario ya entregó correos y la ruta
  HTTPS del QR respondió con la página esperada para un token ficticio.
  **Siguiente.** Completar la prueba del QR con Flutter. [Operación en Lightsail](./deployment-contact-animal-sharing.md)
  · [Contrato Flutter](./frontend-contact-animal-sharing.md).

- **Catálogo de Desparasitación, 2026-12-09.** Base `5e88957` en
  `feature/animal-deworming`. El seeder de catálogos carga cinco tipos de
  producto para Interna y cinco para Externa con IDs estables. La escritura
  valida la categoría y guarda el nombre para la ficha y el histórico.
  Los registros anteriores sin selección devuelven `null`. Pasaron compilación,
  ESLint, 64 pruebas de regresión y 3 con Mongo local, incluido el seeder repetido
  y la lectura tras el traspaso. **Siguiente.** Conectar el selector en Flutter.
  La validación de S3 y FCM reales sigue pendiente en un entorno autorizado.
  [Contrato del selector](./frontend-animal-deworming.md#desplegable-de-tipo-de-producto).

- **Backend de Desparasitación, 2026-12-09.** Base `6ac8cfd` de `origin/main`
  en `feature/animal-deworming`. Registro y edición con dosis de texto libre,
  peso de la aplicación, Vigente por tipo, historial, etiqueta privada y
  recordatorios de 7, 1 y 0 días. El cierre `direct-s3` conserva los IDs,
  copia las etiquetas y fija el histórico del tutor anterior. El formulario
  omite veterinario. Pasaron
  compilación, ESLint, 125 pruebas de regresión y 10 pruebas con Mongo local.
  La prueba de desparasitación cubre edición, traspaso, reversión y cambio
  de destinatario de avisos con S3 simulado.
  **Siguiente.** Validar los prefijos privados y los avisos en un entorno de
  pruebas con Flutter. [Guía de integración](./frontend-animal-deworming.md).

- **Etiqueta del XLSX de Peso.** En `feature/animal-weight`, base `7949bda`,
  la columna Origen muestra «Creación» para el peso registrado al crear el
  animal. Se generó y se volvió a abrir un XLSX con los tres orígenes.
  **Siguiente.** Validar la etiqueta en una nueva descarga tras desplegar.

- **Backend de Peso completo, 2026-12-08.** Base `b508164` en
  `feature/animal-weight`. Se añadieron preferencias por usuario, exportación
  XLSX del historial, importación clínica atómica y corte histórico de solo
  lectura en el traspaso. Pasaron compilación, ESLint, 152 pruebas de regresión
  y dos pruebas con Mongo local sobre historial, preferencias, descarga,
  aceptación clínica, reversión y permisos de ambos tutores. La importación
  inicial requiere fecha, unidad y un solo animal. **Siguiente.** Integrar y
  validar las pantallas en Flutter. [Guía completa](./frontend-animal-weight.md).

- **Módulo de peso, primera entrega, 2026-12-08.** Base `2137979` de
  `origin/main` en `feature/animal-weight`. Implementados el peso inicial,
  el historial manual con edición y eliminación, lectura por rango y
  sincronización de `Animal.weight`. La edición de peso desde la ficha
  conserva su funcionamiento y registra una medición manual. Pasaron
  compilación, 59 pruebas de regresión y la prueba HTTP con Mongo local,
  incluido el reintento concurrente y el acceso tras un cambio de titular
  simulado. **Siguiente.** Implementar preferencias por usuario y completar
  las integraciones clínica y XLSX. [Plan y decisiones](./animal-weight-plan.md).

- **Notas y recordatorios de citas transferidas, 2026-12-08.** Base
  `5bce9d1` en `feature/calendar-transfer-events`. Una copia nueva conserva
  las notas y la configuración del evento original. Agenda programa los
  avisos vigentes con el ID de la copia para el nuevo tutor y conserva sus
  ediciones si después se agregan más animales del mismo traspaso. Pasaron
  compilación, ESLint, 35 pruebas de regresión y 2 con Mongo local. La
  prueba confirmó un solo aviso en la bandeja y en el outbox del destinatario.
  **Siguiente.** Validar una nueva cita con notas y aviso tras desplegar.
  [Guía breve](./frontend-calendar-transfer-events.md#notas-y-recordatorios-de-la-copia).

- **Copiar citas futuras al transferir animales, 2026-12-08.** Base local
  `3e88c0d` sobre `ae2cf9c` de `origin/main` en `feature/calendar-transfer-events`.
  El cierre `direct-s3` guarda la copia de Agenda en la transacción de cada
  animal. Una copia por evento y traspaso reúne las asociaciones confirmadas
  y conserva las ediciones del destinatario. Copia título, fechas y zona
  horaria. La primera versión omitía notas y recordatorios. La compilación y ESLint pasaron, además de
  135 pruebas de regresión y 7 con Mongo local. Se comprobó el caso de cinco
  de diez animales, la exclusión de citas pasadas, el rollback y el reintento.
  **Siguiente.** Tras integrar, verificar las dos Agendas en Flutter.
  [Guía breve](./frontend-calendar-transfer-events.md).

- **409 al aceptar un traspaso con Agenda, 2026-12-08.** Base `ae2cf9c`
  de `origin/main` en `test/transfer-calendar-acceptance`. Se reprodujo en
  Mongo local el 409 con un documento médico pendiente. Un evento asociado,
  incluso con recordatorio, permite reservar la aceptación una vez resuelto
  ese trabajo. La consulta bloqueante lee `medical_documents` y el evento
  sigue en `calendar_events`. Pasaron 6 pruebas con Mongo y 65 de regresión.
  Se añadieron prueba y guía de Flutter. **Pendiente.** Identificar en solo
  lectura el documento del traspaso reportado en su entorno de origen.
  [Guía breve](./frontend-transfer-calendar-medical-conflict.md).

- **Nietos y edición manual tras un traspaso, 2026-12-08.** Base
  `e01a971` de `origin/main` en `fix/genealogy-descendants-transfer`.
  La consulta conectada devuelve los nuevos nietos en ambos órdenes de
  alta. Flutter debe volver a consultar las expansiones que antes estaban
  vacías. El tutor vigente del árbol de origen puede editar datos y foto
  del familiar sin alterar su atribución al creador. Las vistas compartidas,
  conectadas e históricas conservan sus permisos de lectura. Pasaron
  compilación, ESLint y 379 pruebas en 15 suites.
  **Siguiente.** Integrar el cambio y validar la recarga y la edición con
  dos cuentas en Flutter. [Guía breve](./frontend-genealogy-descendants-transfer.md).

- **Compilación de Deploy Backend #118, 2026-12-07.** Base `a46f1fb` de
  `origin/main` en `fix/genealogy-deploy-build`. Se reprodujo en Docker
  el `TS2742` de `confirmedParentLinks`. El tipo de retorno usa los campos
  del dominio que ya proyectaba la consulta. La imagen corregida compiló con
  el mismo Dockerfile y una instalación limpia de dependencias. ESLint pasó.
  La regresión dejó 4.283 pruebas aprobadas, incluidas las de genealogía;
  las ocho suites fallidas se reprodujeron en la base. No cambia el contrato
  de Flutter. **Pendiente.** Integrar la corrección y verificar el nuevo
  Action y la publicación de la imagen antes de reintentar en Flutter.

- **Reemplazo manual tras eliminar un progenitor por ID, 2026-12-07.**
  Base `b1b6378` de `origin/main` en
  `fix/genealogy-manual-parent-replacement`. El alta manual reconoce la
  decisión que confirmó el vínculo del progenitor que permanece, incluso
  si pasa a ser la raíz. Comprueba los períodos de propiedad vigentes y
  conserva el ID de la rama al guardar el reemplazo.
  Se reprodujeron ambos 409 y se validaron los reemplazos por HTTP con
  Mongo simulado. Pasaron compilación, ESLint y 544 pruebas en 25 suites.
  **Siguiente.** Reintentar la operación reportada desde Flutter después
  del despliegue. [Guía breve](./frontend-genealogy-manual-parent-replacement.md).

- **Eliminación manual y por ID en Genealogía, 2026-12-07.** Base
  `5e70033` de `origin/main` en `feature/genealogy-family-unlink`.
  El DELETE de miembros aplica los seis casos documentados de pareja,
  progenitor y cría. Conserva las fichas registradas y el ID de la rama.
  Cada tutor afectado recibe un aviso con el nombre de quien eliminó.
  Las escrituras y los avisos son transaccionales e idempotentes.
  Pasaron compilación, ESLint y 539 pruebas en 25 suites.
  **Siguiente.** Validar en Flutter los tres tipos de acción y la
  navegación de la campanita tras el despliegue.
  [Guía breve](./frontend-genealogy-family-removal.md).

- **Crear manualmente el segundo progenitor, 2026-12-07.** Base
  `1d3634f` de `origin/main` en `feature/genealogy-manual-second-parent`.
  `/family-branches/{id}/partner` acepta `childAnimalId` con
  `type: "MANUAL"` desde el primer progenitor o la cría registrada.
  Verifica la primera aceptación y los períodos vigentes cuando hay dos
  tutores. Guarda un solo registro manual en el árbol del iniciador y
  completa la filiación en la misma rama. Pasaron compilación, ESLint
  y 529 pruebas en 25 suites. Las pruebas HTTP con Mongo simulado cubren
  ambas perspectivas, reintentos y cambio de tutor.
  **Siguiente.** Verificar en Flutter el envío desde «Pareja 1» y «Prog. 2».
  [Guía breve](./frontend-genealogy-create-manual-parent.md).

- **Solicitud de pareja con una cría manual, 2026-12-07.** Base
  `8b6e28a` de `origin/main` en `feature/genealogy-manual-child-completion`.
  `partner-requests` admite `manualChildId` desde el árbol de origen.
  La aceptación guarda la pareja, actualiza `parentIds` de la cría
  seleccionada y sincroniza la ficha manual sin cambiar sus IDs.
  Pasaron compilación, ESLint y 526 pruebas en 25 suites. Las pruebas
  HTTP con Mongo simulado cubren ambas lecturas, selección entre
  hermanos, permisos, reintentos, rechazo y cancelación.
  **Siguiente.** Validar el envío desde «Pareja 1» y la lectura de ambos
  tutores en Flutter. [Guía breve](./frontend-genealogy-manual-child-completion.md).

- **Búsqueda y vinculación iniciada por la cría, 2026-12-07.** Base
  `070af6e` de `origin/main` en `feature/genealogy-child-first-and-search`.
  Buscar ID devuelve todas las coincidencias por prefijo en `items`.
  La petición de primer progenitor desde la cría crea la rama al
  aceptarse. La segunda completa esa rama cuando el nuevo progenitor
  acepta y el consentimiento anterior sigue vigente. Pasaron compilación,
  ESLint y 522 pruebas en 25 suites. Las pruebas HTTP con Mongo simulado
  cubren 63 coincidencias, reintentos, rechazo, cancelación y traspaso.
  **Siguiente.** Validar los llamados y el renderizado desde Flutter en
  integración. [Guía breve](./frontend-genealogy-child-first-and-search.md).

- **Solicitud conjunta de pareja y filiación, 2026-12-07.** Base verificada
  `80515d9` de `origin/main` en `feature/genealogy-family-consent-flow`.
  El flujo de Silvestre reutiliza la aceptación de Pelos en la misma rama
  y los períodos vigentes. Athena confirma pareja y filiación en la
  misma decisión. Si falta esa evidencia o inicia otro integrante, los
  tutores requeridos deciden sobre la misma propuesta. Se conserva el
  contrato de las solicitudes anteriores. Pasaron compilación, ESLint y
  518 pruebas en 25 suites. La reproducción HTTP usa Mongo simulado e
  incluye rechazo, cancelación, cambio de propietario y reintentos.
  **Siguiente.** Validar la campanita y los tres árboles en Flutter tras
  el despliegue autorizado. [Guía de llamados](./frontend-genealogy-family-completion.md).

- **Consistencia entre los tres árboles, 2026-12-06.** Implementada en
  `feature/genealogy-consistent-family` desde `c45479e` de `origin/main`.
  Las altas de crías guardan `parentIds` explícitos. Los vínculos directos
  y conectados devuelven las parejas confirmadas de ramas con el ID
  canónico, sin duplicados. Una pareja de rama antigua puede omitir
  `createdAt`. Compilación, ESLint y 511 pruebas en 25 suites pasaron.
  La prueba HTTP con Mongo simulado verificó los dos órdenes de alta,
  reintentos, aprobaciones separadas, rechazo y cancelación.
  **Siguiente.** Validar el renderizado de los tres árboles en Flutter
  tras un despliegue autorizado. [Guía breve](./frontend-genealogy-family-consistency.md).

- **Nombre de quien respondió en Genealogía, 2026-12-06.** Implementado en
  `feature/genealogy-responder-name` desde `e2faa71` de `origin/main`.
  El detalle devuelve `responderName` y cada aviso de decisión al
  solicitante conserva el nombre guardado al responder. Una aprobación
  parcial emite su propio aviso de campanita y deja la solicitud pendiente.
  Los avisos anteriores sin nombre guardado devuelven `null`.
  Pasaron la compilación, ESLint y 504 pruebas en 25 suites de genealogía,
  notificaciones, traspasos y Agenda. **Siguiente.** Validar en Flutter
  el aviso parcial y el final con dos tutores en integración tras el
  despliegue autorizado. [Instrucción breve](./frontend-genealogy-responder-name.md).

- **Filiación al completar un progenitor, 2026-12-06.** Implementada en
  `feature/genealogy-second-parent` desde `c96c531` de `origin/main`.
  Completar la rama guarda `parentIds` explícitos para las crías y crea
  solicitudes pendientes para las registradas de otro tutor en la misma
  transacción. La aprobación conserva la rama y agrega el vínculo
  confirmado. Se puede corregir por cría una rama existente con un
  progenitor conocido y espacio disponible. Se conservan las filiaciones
  completas y los históricos. Pasaron compilación, ESLint y 265 pruebas
  en 9 suites de genealogía y traspaso.
  **Siguiente.** Validar desde Flutter las vistas de ambos tutores tras
  una aprobación. [Guía breve](./frontend-genealogy-second-parent.md).

- **Edición y tutor creador del pariente manual, 2026-12-06.** Base
  `d599c09` de `origin/main` en `feature/genealogy-manual-relative-edit`.
  El creador puede editar los datos y la foto mientras sea propietario del
  árbol de origen. La ficha devuelve `tutorName` y la rama activa refleja
  los cambios con el mismo ID y filiación. La atribución anterior usa
  una solicitud aceptada o un período de propiedad verificable. Sin
  evidencia suficiente, el registro se mantiene en solo lectura.
  Pasaron compilación, ESLint y 285 pruebas en 10 suites, incluida la
  lectura del dato actualizado desde el árbol de otro tutor.
  **Siguiente.** Validar el PATCH y la lectura compartida desde Flutter en
  integración. [Instrucción breve](./frontend-manual-relative-edit.md).

- **Fecha y ficha de parientes manuales, 2026-12-06.** Implementada en
  `feature/genealogy-manual-relative-details` desde `9296421` de `origin/main`.
  Las ramas activas y conectadas recuperan `birthDate` de los registros
  manuales existentes mediante el ID y su árbol de origen. La ficha devuelve
  los datos guardados y un enlace temporal a la versión de la foto si existe.
  La lectura compartida comprueba el acceso vigente a la rama y devuelve
  `readOnly: true`. Las nuevas ramas archivadas conservan la fecha del corte.
  Pasaron compilación, ESLint y 258 pruebas en 9 suites, incluida una
  prueba HTTP con dos tutores y simulación de Mongo y S3.
  **Siguiente.** Validar la fecha y la foto con ambas cuentas desde Flutter
  en integración. [Guía para Flutter](./frontend-genealogy-integration.md#fecha-y-ficha-de-parientes-manuales).

- **409 al aceptar un traspaso sucesivo, 2026-12-06.** Base `e153ebc` de
  `origin/main` en `fix/transfer-inherited-media`. El mensaje se emite al
  verificar un archivo heredado de la publicación anterior. Los vínculos
  de Genealogía se capturan por separado, al confirmar el cambio de dueño.
  Se reprodujo el 409 por un recibo faltante y se comprobó que la decisión
  queda pendiente, sin cambios de dueño, copias nuevas ni corte de
  Genealogía. El evento `transfer-inherited-source-unverified` identifica
  el tipo de archivo y el motivo del bloqueo. Pasaron compilación, lint y
  257 pruebas en 9 suites con Mongo y S3 simulados. **Siguiente.** Revisar
  en modo de solo lectura el expediente previo y sus archivos en el
  ambiente del reporte para confirmar qué referencia falló.
  [Diagnóstico operativo](./application-map.md#activación-del-primer-traspaso-en-lightsail).

- **Fecha automática de fallecimiento, 2026-12-06.** Implementada localmente
  en `feature/automatic-death-date`, desde `5902d5d` de `origin/main`.
  `PUT /animals/{id}` toma el día de confirmación en `America/Bogota` al
  marcar «Fallecimiento del paciente». Conserva la fecha en reintentos e
  ignora el campo de entrada anterior por compatibilidad. La ficha y
  Genealogía leen la fecha guardada o la marca explícita `deactivatedAt`
  cuando exista. Un fallecimiento histórico sin ambos datos devuelve
  `null`. El esquema anterior carecía de una marca dedicada y `updatedAt`
  también registra ediciones ajenas a la inactivación. Pasaron compilación,
  lint sin hallazgos nuevos y 136 pruebas enfocadas en 10 suites. La regresión
  general pasó 4.233 pruebas en 180 suites y registró 8 suites fallidas por
  configuración de `AuthController` o errores TypeScript de pruebas anteriores.
  **Siguiente.** Validar confirmación y recarga con una sesión autorizada de
  Flutter en el ambiente de integración. [Guía breve para Flutter](./frontend-death-date.md).

- **Fallecimiento y detalle de solicitudes de genealogía, 2026-12-06.**
  El commit `b6c58b4` está integrado en `main` en GitHub por `5236997`.
  Esa versión aceptaba una fecha opcional de fallecimiento. Buscar ID devuelve fechas civiles y el
  estado de fallecimiento de los registros anteriores, incluso sin fecha.
  El detalle autorizado proyecta `senderName` desde el tutor iniciador.
  Se verificó el acceso de solo lectura de Spot a las ramas confirmadas de
  Kiara, con Eithan y sus crías, usando la ruta conectada existente. El
  manual incluye el recorrido, los vínculos individuales y la filiación.
  Pasaron las cuatro pruebas HTTP enfocadas de navegación conectada.
  Pasaron compilación y 4.222 pruebas en 176 suites locales. Los 13 avisos
  y errores previos de ESLint del repositorio de animales se reprodujeron
  sobre la base con los mismos diagnósticos.
  **Siguiente.** Validar el contrato y la navegación desde la campanita en
  Flutter contra un ambiente autorizado de integración.
  [Guía de Flutter](./frontend-genealogy-integration.md#explorar-el-caso-spot-kiara-y-eithan).

- **Agenda personal, 2026-12-06.** Rama local `feature/calendar` desde
  `55ffd1c`, con `de840b9` de `origin/main` integrado. Implementado el CRUD
  de eventos manuales, la lectura por rango con fechas civiles, las notas y
  la asociación de cero o varios animales propios. En un traspaso, el evento
  permanece con su creador
  y la asociación del período anterior deja de aparecer. Se reutilizan el
  ejecutor, la campanita y el transporte de vacunación con antelaciones de
  7, 1 y 0 días. Agenda usa un tipo de aviso y una referencia al evento
  propios. `calendar_events` y sus índices se preparan al arrancar. Compartir
  y los eventos automáticos de próximas dosis quedan fuera de esta entrega.
  Tras el merge pasaron compilación, lint de los archivos TypeScript del
  bloque con los finales de línea locales y 4.221 pruebas en 179 suites.
  Las ocho suites fallidas reproducen los mismos diagnósticos en `de840b9`.
  Los flujos nuevos usaron dobles de Mongo y FCM.
  **Siguiente.** Validar con Flutter en el ambiente de integración, incluida
  la entrega de push en dispositivos. Cambios preparados para integración.
  [Instrucciones para la IA de frontend](./calendar-integration.md).

- **Ramas de genealogía editables, 2026-12-05.** El commit `42b5dff` ya está
  en `origin/main` por el merge `de840b9`. La primera solicitud de cría
  puede crear una rama con el lugar de pareja vacío. El «+» conserva ese ID
  y aplica las aprobaciones por tutor. Las filiaciones individuales
  confirmadas se pueden asociar a la
  rama. Retirar la pareja registrada conserva los progenitores por cría y
  libera el lugar, incluidas las ramas activas con `partnershipEnded: true`.
  El reemplazo conserva las filiaciones confirmadas y valida los nuevos
  vínculos hasta dos progenitores por cría. La consulta de solicitudes
  admite filtro por rama y los reintentos devuelven el resultado inicial.
  Pasaron compilación, lint, formato y 3.971 pruebas de genealogía y
  transferencias en 145 suites locales, con dobles para los flujos nuevos.
  **Siguiente.** Integrar el contrato en Flutter y validar con dos cuentas
  la primera cría, el «+», el reemplazo y la recarga en el ambiente de
  integración. Despliegue y cambios de infraestructura pendientes de
  autorización del ambiente.
  [Instrucciones para Flutter](./frontend-genealogy-integration.md) ·
  [Contrato HTTP](./animal-genealogy-strategy.md#ramas-con-segundo-progenitor-por-completar).

- **Vistas de genealogía y aprobación de crías, 2026-12-05.** Rama
  `feature/genealogy-previews` desde `690a157` de `origin/main`. La búsqueda
  autorizada incluye nombre y correo enmascarado del tutor. La fecha de
  nacimiento se incluye en las vistas autorizadas de registrados y se conserva
  al capturar nuevos históricos. Las propuestas de crías de otra cuenta usan
  un único ID, invitan en paralelo a los tutores externos y confirman los
  vínculos al completar las aprobaciones. Un rechazo preserva la rama y
  comunica el resultado a los participantes. Pasaron compilación, lint y
  3.966 pruebas locales de genealogía y transferencias, incluidas la aprobación
  doble, el rechazo tras una aprobación y el transporte de avisos simulado.
  **Siguiente.** Validar el listado, las acciones y los avisos con Flutter en
  el ambiente que despliegue el equipo.
  [Contrato HTTP](./animal-genealogy-strategy.md#aprobar-una-cría-de-una-pareja-confirmada).

- **Recordatorios de vacunación, 2026-12-05.** Rama
  `feature/vaccination-reminders` publicada en `34a6d2a`, dos commits por delante
  de `main` al verificar GitHub. La revisión
  guarda intervalos por vacuna confirmada y animal. El detalle expone el
  interruptor con versión. El ejecutor prepara sus índices al arrancar y
  publica campanita y outbox por cada intervalo desde las 09:00 de Colombia,
  con recuperación durante el mismo día civil. Evita duplicados y revalida
  el documento y tutor antes del push. Reutiliza la configuración desplegada
  de FCM. Pasaron la compilación, lint y 4.165 pruebas locales de documentos
  médicos, transferencias y genealogía, incluidos reinicio, cambio de dueño
  y reversión de escritura simulada. El cierre de integración pasó 75 pruebas
  enfocadas y lint, incluida la ruta HTTP al carné y el acceso limitado al
  destinatario del aviso.
  **Siguiente.** Integrar a `main` y desplegar a cargo del equipo. Confirmar el
  arranque y probar campanita, apertura del carné y entrega FCM en Android e iOS.
  Sin cambios en producción, AWS ni Flutter durante este bloque.
  [Verificación en Lightsail](./medical-document-ai.md#verificar-recordatorios-después-del-despliegue)
  · [Prueba de Flutter](./frontend-medical-document-integration.md#probar-recordatorios-en-el-ambiente-de-integración).

- **Sustitución con invitaciones por cría, 2026-12-05.** Base verificada
  `60b03c9` en `feature/animal-genealogy`. Tras retirar una pareja manual,
  la solicitud al tutor del animal registrado admite
  `inviteChildrenSeparately: true`. Aceptar la pareja conserva la rama y
  crea las solicitudes por cría con avisos y outbox en la misma
  transacción. Cada aprobación agrega solo su vínculo, conserva los
  documentos y las fotos manuales y respeta las versiones de propiedad.
  Pasaron 189 pruebas locales con dobles, compilación y lint.
  **Siguiente.** Validar el flujo con Flutter en el ambiente desplegado,
  incluidos la campanita, el push y el histórico de transferencia.
  Pendiente definir el consentimiento de un tercer tutor.
  [Contrato HTTP](./animal-genealogy-strategy.md#sustituir-una-pareja-manual-por-un-animal-registrado).

- **Desvinculación de animales registrados, 2026-12-05.** Base verificada
  `16f2b92` en `feature/animal-genealogy`. El tutor de cualquiera de los
  dos animales puede retirar su relación vigente. Se conservan los otros
  vínculos parentales y el histórico. Las ramas con crías muestran
  `partnershipEnded` al terminar la pareja y `parentIds` cuando se retira
  un progenitor de una cría. El backend comprueba las reservas de ambos
  animales y vuelve a comprobar la pareja antes de aprobar crías.
  Pasaron 185 pruebas de regresión, 19 enfocadas tras añadir la reserva del
  segundo animal, compilación y lint. Integración con Flutter y Lightsail
  pendiente. **Siguiente.** Reenvío de las invitaciones correspondientes
  al sustituir un pariente manual por un animal registrado.
  [Contrato HTTP](./animal-genealogy-strategy.md#desvincular-animales-registrados).

- **Retiro de parientes manuales, 2026-12-05.** Base verificada `24ba143`
  en `feature/animal-genealogy`. El tutor del árbol puede retirar un nodo
  manual con un DELETE idempotente. Si retira la pareja manual de una
  rama, se conserva el mismo lugar, el resto de la familia y la opción
  de completarlo con un animal registrado. Se preservan los cortes
  históricos y se rechazan los retiros que dejarían vínculos huérfanos.
  Pasaron 180 pruebas locales de genealogía, traspaso de fotos, coordinación
  y push, además de compilación y lint. Integración con Flutter y validación
  en el entorno desplegado pendientes. **Siguiente.** Retiro de vínculos
  entre registrados y reenvío de las invitaciones de sustitución.
  [Contrato HTTP](./animal-genealogy-strategy.md#retirar-un-pariente-manual).

- **Lectura ampliada de genealogía, 2026-12-05.** Base verificada
  `0285b83` en `feature/animal-genealogy`. Desde un animal propio se pueden
  explorar vínculos registrados, ramas y parientes manuales en páginas de
  solo lectura. Cada salto exige un vínculo confirmado. Los períodos
  cerrados impiden ampliar el árbol activo de un animal que el usuario
  transfirió y que pertenece a otro tutor. Los cortes históricos se
  consultan por las rutas existentes. Pasaron 124 pruebas de genealogía,
  histórico, transferencia de fotos y push con dobles locales, además de
  compilación y lint de los archivos modificados. Integración con Flutter
  y entorno desplegado pendiente. **Siguiente.** Retirar parientes y
  vínculos, preservando las ramas ajenas a la operación, y resolver el
  tratamiento de crías dependientes antes de sustituir un nodo manual.
  [Contrato HTTP](./animal-genealogy-strategy.md#explorar-ramas-conectadas).

- **Aprobación del segundo progenitor en una rama abierta, 2026-12-05.**
  Base `2113ee5` en `feature/animal-genealogy`. Se reserva únicamente la
  rama elegida y se avisa al tutor del candidato. La aceptación confirma el
  lugar y los vínculos con sus crías en una transacción. Rechazo,
  cancelación, vencimiento y traspaso liberan el lugar. El corte histórico
  conserva solo la rama y los vínculos confirmados. Validación de las rutas,
  aviso, reintento, histórico y regresiones de push y transferencia. Pasaron
  20 pruebas enfocadas, compilación y lint. **Siguiente.** Ampliar la lectura
  de relaciones conectadas con autorización y definir el retiro y
  sustitución de nodos. Vacunación queda después de genealogía.
  [Contrato HTTP](./animal-genealogy-strategy.md#completar-el-segundo-progenitor-entre-tutores).

- **Aprobación de crías en parejas de distintos tutores, 2026-12-05.**
  Base verificada `5b65800` en `feature/animal-genealogy` con ramas
  persistentes locales. El tutor propone una cría manual o una registrada
  propia desde una pareja confirmada. La API avisa al otro tutor y deja la
  cría en la solicitud hasta la aceptación. Al aceptar, guarda la cría y
  sus vínculos en la rama de forma atómica. Reintentos conservan ID y avisos;
  rechazo, cancelación, vencimiento o cambio de dueño preservan la rama.
  Pasaron 182 pruebas locales de genealogía, push y transferencias,
  compilación y lint. **Siguiente.** Integrar la aprobación del segundo
  progenitor cuando el espacio de la rama esté vacío, revisar lectura
  extendida y reglas de retiro. Vacunación queda después de genealogía.
  [Contrato HTTP](./animal-genealogy-strategy.md#aprobar-una-cría-en-una-pareja-de-distintos-tutores).

- **Ramas familiares persistentes, 2026-11-29.** Base `5b65800` en
  `feature/animal-genealogy`. El backend crea un ID por círculo azul,
  agrega crías manuales o registradas a la rama elegida y permite completar
  el progenitor con formulario o con un animal del mismo tutor. Las altas,
  vínculos e idempotencia comparten una transacción. La API conserva el árbol
  activo e histórico y Mongo prepara ambas colecciones al arrancar.
  Verificamos dos ramas, un reintento, un conflicto, el histórico y los
  flujos previos de transferencia en 153 pruebas con Mongo y S3 simulados.
  Compilación y lint correctos. **Siguiente.** Reservar la rama en la solicitud
  entre tutores y vincular la aceptación, el rechazo y la cancelación al
  mismo lugar. [Contrato HTTP](./animal-genealogy-strategy.md#ramas-con-segundo-progenitor-por-completar).

- **Rama abierta reportada por Flutter y búsqueda temprana, 2026-11-29.**
  Base `5b65800` en `feature/animal-genealogy`. La búsqueda por `q` acepta
  `AR-F` y `AR-F0`, con autorización, vista previa y máximo de 10 resultados.
  La búsqueda exacta sigue por `code`. Pasaron 12 pruebas HTTP con Mongo y
  S3 simulados, compilación y lint. La revisión del informe identifica que
  la identidad de una rama con un progenitor pendiente aún no se guarda.
  El [flujo de ramas](./animal-genealogy-strategy.md#ramas-con-segundo-progenitor-por-completar)
  cubre altas, confirmación, concurrencia e histórico. **Siguiente.** Definir
  quién consiente en una rama entre tutores y qué ocurre con los nodos que
  dependen de una cría al eliminarla. Después validar dos ramas abiertas del
  mismo animal y completar solo la elegida.

- **400 de pareja y cría manuales, 2026-11-29.** Base `3f33d81` en
  `feature/animal-genealogy`. Se reprodujo el rechazo de `familyBranchId`
  en `manual-relatives` para `PARTNER` y `CHILD`. El alta de pareja devuelve
  su `id`, que el alta de una cría de esa pareja envía en `familyPartnerId`.
  Para una madre manual de una cría manual existente se usa `MOTHER` con el
  `id` de la cría en `anchorId`. Pasaron 17 pruebas de HTTP con persistencia
  y S3 simulados, además del lint. **Siguiente.** Flutter envía solo los campos
  del contrato y verifica las altas en la rama y su recarga.

- **Agregar la madre de una cría ya vinculada, 2026-11-29.** Base `0769369`
  en `feature/animal-genealogy`. La captura aclaró que se parte de una cría
  existente. El DTO rechaza `familyBranchId` durante la validación, antes de
  guardar la solicitud o los avisos. Las rutas actuales ya admiten `MOTHER`
  desde la cría, con vínculo directo si comparten tutor y solicitud si la
  madre tiene otro tutor. Si el emisor posee a la madre, puede iniciar la
  solicitud inversa con `CHILD`. Pasaron 21 pruebas de HTTP con Mongo simulado
  y lint. **Siguiente.** Flutter corrige el origen, parentesco y ruta de la
  acción. Verificar ambos flujos y refrescar la rama al confirmar.

- **Varias parejas y crías por pareja, 2026-11-29.** Base `8e27f81` en
  `feature/animal-genealogy`. Con `CHILD`, `familyPartnerId` identifica la
  pareja elegida. En el árbol manual se conserva en un solo ítem activo e
  histórico. Para animales registrados del mismo tutor se guardan ambos
  vínculos en una transacción y se admiten reintentos. Se verificaron dos
  parejas con dos crías cada una en ambos flujos, el histórico de la cría
  manual, compilación y lint. Pasaron 46 pruebas de genealogía y la prueba
  adicional de histórico con Mongo y S3 simulados. **Siguiente.** Tras
  desplegar, probar el alta desde el botón de pareja de Flutter. Definir la
  confirmación conjunta entre tutores y la cría registrada con pareja manual.
  [Contrato HTTP](./animal-genealogy-strategy.md#búsqueda-y-vínculos-de-animales-registrados).

- **Búsqueda de registrados y progenitor en genealogía, 2026-11-29.** Base
  `e947def` en `feature/animal-genealogy`. Se agregó búsqueda parcial por
  código, vista previa de foto firmada y `PARENT` para vínculos directos y
  solicitudes entre tutores. Se conserva la búsqueda exacta y la validación
  de los roles explícitos. Pasaron 38 pruebas de genealogía con Mongo y S3
  simulados, compilación y lint de los archivos modificados. **Siguiente.**
  Tras desplegar, integrar `q`, `profilePictureUrl` y `PARENT` en Flutter y
  verificar el flujo entre tutores con una foto real en S3.
  [Contrato de búsqueda](./animal-genealogy-strategy.md#búsqueda-y-vínculos-de-animales-registrados).

- **Preparación del piloto de genealogía, 2026-11-29.** Las rutas de
  genealogía aparecen en el Swagger público. Preparar backend y AWS antes
  de la primera prueba integrada de Flutter con campanita y push.
  El [runbook](./animal-genealogy-strategy.md#preparación-en-aws-y-lightsail-antes-de-la-prueba-integrada)
  documenta el alcance de la política, el corte y las comprobaciones.
  Las capturas de S3 confirman versionado y Object Lock habilitados y
  retención predeterminada deshabilitada. La política compartida ya cubre
  el histórico. Se indicó ampliar esa regla a las fotos activas del árbol.
  Lightsail confirmó `direct-s3`, retención hasta
  `2026-12-30T23:00:00.000Z` y push de transferencias activo. Después de
  recrear `app`, el contenedor expone el corte de genealogía
  `2026-11-29T16:16:03.000Z`. El log de arranque confirmó
  `genealogy-requests-storage-prepared`, `notification-push-storage-prepared`
  y `transfer-push-mounted`. **Siguiente.** Probar desde Flutter una
  solicitud nueva con campanita y push en Android y iOS. Confirmar la
  regla guardada de S3 antes de probar las fotos y el histórico.

- **Respuesta de una decisión de transferencia confirmada, 2026-11-29.**
  Base `2991412` en `feature/animal-genealogy`. Flutter reportó un 503
  después de guardar la decisión parcial y confirmó un 200 posterior.
  Cuando se interrumpe el avance inmediato, el POST ahora consulta la
  decisión persistida y devuelve 200 con el estado confirmado. El
  reanudador existente continúa con los ítems pendientes. El 503 se
  conserva cuando el backend aún no puede confirmar la decisión o leer
  su resultado. Pasaron 193 pruebas en cuatro suites con Mongo y S3
  simulados, compilación y lint. **Siguiente.** Tras desplegar, probar una
  decisión parcial con «Otro» y observar el estado final desde el detalle.
  [Contrato HTTP](./frontend-animal-transfer-foundations.md#contrato-http-de-aceptación-para-el-ensayo-local).

- **Transferencias sucesivas y claves S3, 2026-11-28.** Base `e890c2e` en
  `feature/animal-genealogy`. El nuevo 409 tiene el mensaje
  `Unsupported archive generation destination` y dos animales elegidos.
  Reproducido localmente por la acumulación de segmentos de generación en
  un documento heredado. En `direct-s3`, el destino nuevo compacta solo
  esos segmentos al superar 1.024 bytes y conserva la categoría y el nombre.
  Si el histórico supera el límite, usa una clave corta bajo el archivo del
  período. La admisión, las copias y su verificación calculan el mismo
  destino y conservan la referencia versionada al origen. Validado un
  documento a través de ocho traspasos y su descarga histórica inicial con
  Mongo y S3 simulados. Pasaron 3912 pruebas en 144 suites, compilación y
  lint focalizado. **Siguiente.** Conciliar el caso de Lightsail con las
  métricas de ruta y probar la misma decisión si sigue pendiente.

- **Transferencia parcial con «Otro», 2026-11-28.** Base `e8258fc` en
  `feature/animal-genealogy`. La consulta de solo lectura del caso
  reportado confirmó `REJECTED`, versión 2 y ambos ítems rechazados, con
  motivo `OTHER` y comentario. La ruta HTTP guarda ese rechazo total cuando
  recibe `acceptedAnimalIds: []`. El ensayo HTTP confirma el 409 al intentar
  una aceptación parcial sobre una solicitud ya rechazada. El ensayo
  `direct-s3` con Mongo y S3 simulados confirma `PARTIALLY_ACCEPTED` para una
  solicitud pendiente con la selección correcta y «Otro», sin duplicados
  al repetir. Pasaron 191 pruebas focalizadas antes del seguimiento y las
  32 de la suite HTTP tras agregar el caso de rechazo total seguido de
  aceptación parcial. Compilación y ESLint correctos. **Siguiente.** Revisar
  en Flutter si el diálogo de motivo envía un POST o pierde la selección.
  Repetir con una solicitud nueva y confirmar un solo POST final.

- **Genealogía — campanita y push, 2026-11-28.** Base `379166a` en
  `feature/animal-genealogy`, coincidente con su referencia remota. La bandeja
  compartida incluye solicitud recibida, respuestas y vencimiento. La
  solicitud vence a los 30 días y la aceptación registra el vínculo. El
  traspaso `direct-s3` cierra las pendientes afectadas por cambios de dueño.
  Los índices se preparan al arrancar. Solo la solicitud recibida admite push.
  Su corte `GENEALOGY_PUSH_FROM` es opcional y reutiliza la instalación y
  el proyecto Firebase existentes. El envío comprueba la vigencia y ambos
  dueños en la misma transacción que concede el intento.
  **Validación local.** Compilación y ESLint focalizado correctos. Pasaron
  3908 pruebas en 144 suites de genealogía y transferencias. Verificados el
  contrato HTTP mixto, los avisos sin duplicados y el envío con Mongo, FCM y
  S3 simulados.
  **Publicación.** El merge `5460f8a` entró a `main`. El
  [workflow 93](https://github.com/mccastrillon12/AnimalRecord/actions/runs/46221007803)
  falló durante la generación de declaraciones TypeScript con tres
  `TS2742` en el adaptador de genealogía registrada. El arreglo explicita
  los tipos de retorno del dominio. La imagen completa compiló en Docker
  con `node:20-alpine`, dependencias nuevas y solo archivos del repositorio
  más el arreglo. ESLint y diez pruebas focalizadas correctos. La imagen
  corregida se publica al incorporar el arreglo a `main`.
  **Siguiente.** Integrar la bandeja mixta y el canal Android en Flutter antes
  de configurar el corte para nuevas solicitudes. Verificar el push en Android
  y iOS y el traspaso con fotos en AWS. Este bloque se verificó localmente.
  [Contrato de avisos](./animal-genealogy-strategy.md#contrato-de-avisos-para-flutter).
- **Base verificada.** `290815e` en `codex/transfer-notifications`, con
  árbol limpio al iniciar el bloque 346.
  El bloque **331** implementa el primer traspaso en el mismo backend con
  `TRANSFER_ACCEPTANCE_MODE=direct-s3`. Desde la reserva y el manifiesto
  originales, persiste un permiso por destino, copia versiones explícitas
  con retención y verifica el contenido antes de publicar el histórico y
  cambiar dueño y referencias en una transacción. Una copia sin confirmar
  conserva `PROCESSING`. Los permisos emitidos se reconcilian por lectura.
  Se conserva el contrato HTTP y los cambios previos del bloque 330.
  [Estrategia](./animal-transfer-strategy.md#despliegue-con-el-backend-y-el-bucket-actual).
- **Preparación automática de push — bloque 346.** El usuario confirmó desde
  Lightsail que el JSON se lee dentro del contenedor y que faltan las cuatro
  colecciones de dispositivos y envíos. `NotificationModule` las prepara con
  sus índices al arrancar, incluso con FCM desactivado, mediante el preparador
  que comparte con solicitudes. Conserva lo existente y registra la fase
  ante un fallo. **Validación local.** Pasaron 141 pruebas en siete suites con
  dependencias simuladas, incluido el arranque repetido y la recuperación de un
  índice faltante. Build, ESLint y compilación del arnés Mongo correctos.
  El próximo paso es desplegar con `TRANSFER_PUSH_ENABLED=false`,
  comprobar `notification-push-storage-prepared` y luego probar la activación
  acordada. [Activación](./animal-transfer-strategy.md#activación-del-envío-push-de-transferencias).
- **Push de transferencias — bloque 345.** El mismo backend monta un ejecutor
  opcional de FCM HTTP v1. Exige un corte explícito y permisos nuevos ligados
  al receptor, dispositivo y solicitud pendiente. El push visible lleva el
  conteo y el contrato de navegación de la guía Flutter. Solo un rechazo
  estructurado de cuota habilita reintento automático. La configuración queda
  desactivada por defecto. **Validación local.** Pasaron 332 pruebas en 14
  suites de notificaciones, HTTP y transferencias con dependencias simuladas,
  incluidas 65 de envío y persistencia. Build, ESLint y compilación del arnés
  Mongo correctos. El próximo paso es verificar el almacenamiento y la
  credencial del ambiente autorizado, fijar el corte y validar Android e iOS
  con una solicitud nueva. Sin cambios en Flutter ni ejecución en infraestructura.
  [Activación](./animal-transfer-strategy.md#activación-del-envío-push-de-transferencias)
  y [contrato Flutter](./frontend-animal-transfer-foundations.md#campanita-y-avisos-leídos-disponibles).
- **Vencimiento de transferencias — bloque 344.** Las solicitudes nuevas guardan
  60 días exactos en UTC. Al alcanzar el límite, la API devuelve `EXPIRED` y bloquea
  nuevas decisiones. Un barrido del mismo backend cierra únicamente pendientes
  y guarda la liberación de claims, la auditoría y el aviso al emisor de forma
  atómica. Las aceptaciones en `PROCESSING` continúan. Las solicitudes sin
  `expiresAt` conservan el tratamiento previo. **Validación local.** La
  regresión aprobó 134 suites y detectó tres expectativas previas al nuevo
  filtro e índice. Tras actualizarlas, aprobaron las cinco suites focalizadas
  con 101 pruebas, incluido el arranque y cierre del ejecutor. Build,
  compilación del arnés Mongo y ESLint correctos. Mongo real pendiente
  de autorización.
  [Estrategia de vencimiento](./animal-transfer-strategy.md#plazo-de-respuesta-de-60-días--requisito-del-2026-11-25)
  y [guía Flutter](./frontend-animal-transfer-foundations.md#solicitudes-pendientes-disponibles-bloque-54).
- **Marcar todo leído — bloque 343.** `PATCH /notifications/read-all` acepta
  una clave UUID por cuenta y devuelve 204. Guarda un comprobante y actualiza
  los avisos propios sin leer visibles al corte en la misma transacción.
  Repetir una operación guardada conserva sin leer los avisos posteriores.
  `notification_read_all_operations` se prepara al iniciar la aplicación.
  Si falla esa preparación, solo el marcado global queda indisponible.
  **Validación local.** 133 pruebas de notificaciones, dispositivos y cola en
  ocho suites con dependencias simuladas. Build, ESLint de archivos cambiados y
  compilación del arnés Mongo correctos. Pendiente la prueba del nuevo endpoint
  contra Mongo real en un entorno autorizado.
  [Contrato para Flutter](./frontend-animal-transfer-foundations.md#campanita-y-avisos-leídos-disponibles).
- **Notificaciones de transferencias — bloque 342.** El backend crea avisos de
  solicitud y resultado según la matriz del 2026-11-26. Al finalizar una decisión
  mixta, el emisor recibe un resumen y el receptor un aviso por grupo. Los avisos
  se guardan con el cambio final en la misma transacción. Solo la solicitud
  entrante se encola para push. `TRANSFER_RECEIVED_V1` excluye el trabajo de la
  cola anterior y confirma el tipo antes de conceder el envío. `GET /notifications/{id}`
  consulta el aviso propio y conserva la lectura. Los avisos anteriores siguen
  disponibles.
  El bloque 345 añade el ejecutor, el adaptador FCM y el corte por ambiente.
  La prueba en dispositivos sigue pendiente. Agenda, dosis y genealogía
  quedan para entregas posteriores. **Validación local.** 137 suites y 3832
  pruebas aprobadas en `test/animal-transfer`, incluidas HTTP con servicios
  simulados. Build, compilación del arnés Mongo y ESLint de los TypeScript
  cambiados correctos. El arnés optativo de Mongo y el envío real quedan
  pendientes de validación en infraestructura autorizada.
  [Matriz](./animal-transfer-strategy.md#matriz-de-canales-y-primera-entrega-del-2026-11-26)
  y [contrato para Flutter](./frontend-animal-transfer-foundations.md#campanita-y-avisos-leídos-disponibles).
- **Plan de fechas y notificaciones extensibles, 2026-11-25.** El vencimiento
  de transferencias nuevas se implementó en el bloque 344. Sigue pendiente
  cómo incorporar las solicitudes existentes.
  Base común de notificaciones por recurso para transferencias, agenda/vacunas y
  futuras solicitudes de genealogía; sin desarrollar genealogía ni extenderle el
  plazo automáticamente. Ejecutor periódico del mismo backend con consultas
  indexadas de fechas, lotes, reloj e idempotencia; reglas separadas por dominio.
  Sin cambios de código, pruebas nuevas, migración, envíos ni infraestructura.
  [Regla de 60 días](./animal-transfer-strategy.md#plazo-de-respuesta-de-60-días--requisito-del-2026-11-25)
  y [ejecutor/notificaciones](./animal-transfer-strategy.md#extensión-común-y-revisión-de-fechas--propuesta-del-2026-11-25).
- **Planificación de recordatorios de vacunación, 2026-11-25.** Sin desarrollo:
  el administrador plantea agenda automática al aceptar vacunación con próxima
  dosis y campanita/push dos o tres días antes. Se verificaron `nextDoseDate`
  (texto libre), extracción validada, asignaciones por animal y persistencia de
  aceptación. Propuesta: fecha confirmada inequívoca, recordatorio durable,
  aceptación/programación atómica y ejecutor del mismo backend; reutilizar bandeja
  y push extendiendo su contrato hoy ligado a transferencias. FCM sigue sin conectar.
  Pendientes hora/zona/antelación y reglas de reemplazo, fechas tardías, duplicados
  entre documentos, cancelación y traspaso tras aviso. No se ejecutaron pruebas
  nuevas ni infraestructura, ni se cambiaron runtime o contratos de Flutter.
  [Estrategia y decisiones abiertas](./medical-document-strategy.md#recordatorios-de-próximas-dosis).
- **Revisión push, 2026-11-21; sin activación.** Referencia histórica, con alcance
  de avisos y canales actualizado el 2026-11-26. Árbol limpio al iniciar. Se
  comparó la guía de Flutter con bandeja/dispositivos/outbox/procesador actuales.
  Flutter reporta Firebase `animalrecord-12904`, canal `animal_transfers` y APNs
  configurados; no se verificó remotamente. La base existe, pero faltan adaptador
  FCM, ejecutor, payload visible, preparación operativa y ajustes de contrato.
  La propuesta original contemplaba cambios en rutas y campos de dispositivos,
  tipos y destinatarios de avisos, `animals` y `read-all`. En esa revisión la
  aceptación parcial carecía de aviso para su grupo rechazado. La agrupación
  del bloque 342 incluye ese aviso.
  **Validación de la revisión:** 100/100 pruebas en seis suites locales
  de notificaciones, dispositivos y push con persistencia/transporte simulados.
  Sin Firebase/AWS/Mongo/Docker reales, cambios de runtime, despliegue ni Flutter.
  Siguiente paso propuesto: cerrar contrato compatible y agrupación, desarrollar
  con FCM simulado y conectar el proveedor/ejecutor dentro de este mismo backend.
  [Comparación y pendientes](./animal-transfer-strategy.md#revisión-de-la-propuesta-flutter-2026-11-21).
- **Incidencia de arranque — bloque 339.** Lightsail reportó la imagen
  `06faab9cb620aa999e9739247dc4e6f3f83f2189`; la comparación de solo lectura
  en GitHub confirma que incluye `010d6ba` y conserva su árbol. Ambos catálogos
  devolvían 200 con `[]`, también dentro del contenedor, y la consulta primaria
  a `AnimalRecord` confirmó ambas colecciones vacías. Había un mensaje previo
  de semillas completadas; no se confirmó cuándo se vaciaron los datos.
  Tras reiniciar, el contenedor entró en bucle con salida 1, sin OOM y
  `The animal ownership period is inconsistent`; `/docs` devolvió 502.
  El inicializador de propiedad abortaba antes de alcanzar los catálogos.
  El bloque 339 registra y aísla esos conflictos por animal durante el arranque,
  permitiendo continuar y sembrar los catálogos. Conserva el rechazo de
  escrituras y no repara dueños, periodos, reservas ni históricos. La
  inicialización solo crea el primer periodo cuando no hay periodos guardados
  ni señales conocidas de transferencia/reserva; una discrepancia existente
  no provoca upserts. Los errores de infraestructura siguen propagándose.
  **Validación local:** 230/230 pruebas en diez suites con Mongo/S3 simulados,
  incluido arranque Nest con conflicto y ambos catálogos poblados, rechazo de
  escrituras, creación inicial idempotente, periodos posteriores intactos y
  transferencia de ida/vuelta. Build, compilación de arneses, ESLint y diff
  correctos. No se ejecutó infraestructura real ni se modificó producción.
  **Recuperación reportada por el administrador, 2026-11-19:** PR #71
  fusionado en `be4494f59708f55e5d5e19f3c3ee98221b184608`; imagen descargada
  con esa revisión y servicio `app` recreado con Compose v2, compatibilidad
  y sin dependencias. `/docs` respondió 200; los dos catálogos respondieron
  200 con cinco y tres opciones, respectivamente, y `requiresComment: true`
  solo para `OTHER`. Se confirma recuperación HTTP y carga de catálogos,
  no reparación de metadatos ni validación real de otra transferencia.
  Watchtower informó `Updated=0` y pasó de tres a dos contenedores escaneados
  mientras `app` estaba en reinicio. No se modificó su configuración.
  Pendiente leer los UUID con conflicto y revisar sus datos por separado.
- **OTP para todos los métodos — bloque 340, guardado en `fc5347a`.** Flutter
  reportó a las `21:13:39.520Z` un 409 de `POST /animal-transfers/otp-challenges`:
  `The account has no supported registration OTP channel`. El administrador
  identifica la cuenta como correo/contraseña y solicita habilitar todos los
  métodos. No se leyó su perfil persistido: EMAIL con correo guardado ya estaba
  admitido y los bloques 338–339 no cambiaron esa selección. El bloque 340
  comparte la selección entre `TransferOtp` y `UserCodeSender`: PHONE prefiere
  celular; EMAIL/GOOGLE/APPLE/MICROSOFT prefieren correo; si falta, utiliza el otro
  contacto del perfil. Sin ambos, 409 con `The account has no registered email
  or phone for transfer verification`, antes de guardar/enviar. No altera el
  método de registro, login, códigos de cuenta, rutas, cuerpos ni variables.
  Conserva cinco dígitos, cuotas, hash ligado al canal/contacto y consumo único.
  **Validación:** 108/108 en cinco suites locales, incluida creación HTTP de
  solicitud y OTP; tras añadir dos casos de lectura EMAIL/legado mediante el
  repositorio real con Mongo simulado, 14/14 adaptadores (110 casos distintos
  verificados en total). Registro conserva su selección previa en los cinco
  métodos. Build, compilación de arneses, ESLint y diff correctos. El sandbox
  bloqueó inicialmente HTTP local; la repetición autorizada usó solo loopback.
  Dos suites heredadas de login/repositorio de usuario no compilan por imports
  relativos rotos; se mantienen como deuda, sin afirmar suite global verde.
  Sin Mongo/SMTP/SNS/AWS reales, migración, despliegue ni cambios en Flutter.
  **Siguiente paso:** el administrador despliega y Flutter solicita/verifica OTP
  con la cuenta afectada y cuentas sociales. Si falta contacto, revisar su perfil;
  no fabricar datos ni cambiar `authMethod` para eludir la validación.
  **Seguimiento de entrega:** Flutter reportó a las `21:57:43.973Z` del
  2026-11-19 un 502: `Transfer verification delivery could not be confirmed`.
  Corresponde al catch del transporte, después de persistir DELIVERY_PENDING;
  no acredita ausencia de entrega. El bloque 340 no modificó Nodemailer, SNS
  ni su configuración. Pendiente identificar el canal/proveedor que falló;
  para correo, comprobar configuración y conexión/autenticación SMTP desde el
  contenedor con `verify()`, sin enviar mensajes ni exponer credenciales.
  Esa comprobación no valida destinatario, remitente ni entrega de un OTP.
  El administrador ejecutó `verify()` desde Lightsail: puerto 465, TLS activo,
  ninguna variable MAIL requerida ausente; resultado `EAUTH`, SMTP 535.
  Confirma rechazo de autenticación SMTP con la configuración del contenedor,
  no la causa exacta de las credenciales ni una entrega real. Pendiente revisar
  correspondencia MAIL_USER/contraseña de aplicación de la cuenta remitente,
  recrear solo `app` con la configuración corregida y repetir `verify()` antes
  de solicitar otro OTP explícitamente. No cambiar puertos, desactivar TLS ni
  registrar secretos. El equipo no ha ejecutado estos cambios en producción.
  Posteriormente el administrador confirmó resuelto el envío de correo.
- **Incidencia de aceptación con periodos ausentes, 2026-11-19 (Bogotá).** Flutter
  reportó a las `2026-11-20T01:00:36.737Z` un 409 al decidir la solicitud
  `76f51a62-a51d-5c67-a761-3722fc2f0d47`: `Initial active ownership period
  required; retained history capture remains unavailable`. La guarda de
  `buildAcceptanceCandidate` exige el conjunto de periodos y el ACTIVE del dueño
  esperado; el mensaje agrupa varias discrepancias y no prueba ausencia de un
  periodo concreto. El cambio OTP de `fc5347a` no modifica esta preparación.
  **Validación diagnóstica:** 123/123 pruebas en cuatro suites locales de
  preparación, inicio, repositorio e inicialización de propiedad, con persistencia
  simulada. No reproducen por sí solas los datos reportados.
  **Consulta del administrador:** solicitud REJECTED, versión 2; ítem REJECTED,
  dueño esperado y versión 1. El animal `811246f0-a3d6-485a-8157-73d1dea6fbee`
  conserva ese dueño y el control versión 1, pero `Periodos: []`. Esa ausencia
  es incompatible con la guarda de aceptación. No se confirmó cuándo ni por
  qué falta el periodo, ni la causa de la posterior decisión de rechazo.
  El administrador también reporta transferencia exitosa con un animal totalmente
  nuevo. Se continúa el piloto acordado con animales nuevos y solicitudes nuevas;
  la rechazada no puede reutilizarse para aceptar. No se aplica cambio de runtime
  ni reparación de datos por este diagnóstico. Recuperar el animal afectado queda
  separado: requiere revisar procedencia, controles completos e históricos antes
  de decidir una reparación; la versión 1 no prueba ausencia de historia borrada.
- **Responsables clínicos históricos — bloque 341, guardado en `124569f`.** El
  administrador confirmó nombres correctos en la ficha viva y ausentes para los
  dueños anteriores después de A → B → C. Flutter registró `historical=true`,
  `source=historical`, dos documentos y `uploadedBy:null`. La proyección pública
  médica del histórico omitía el campo aunque estaba capturado. Se reproduce el
  fallo con una prueba antes del arreglo y se incluye `uploadedBy` en su allowlist.
  El histórico devuelve el responsable capturado en `entries[].data.uploadedBy`,
  sin consultar nombres actuales ni reescribir snapshots, hashes o documentos.
  La ausencia de procedencia antigua permanece desconocida.
  **Validación:** 145/145 en cinco suites locales con Mongo/S3 simulados, incluida
  HTTP de A → B → A y A → B → C, documento adicional de B, responsables originales
  en las vistas de A/B/C, lectura sin mutaciones, descargas protegidas y replay
  sin duplicados. Build, compilación de arneses, ESLint y diff correctos. El
  sandbox bloqueó seis casos HTTP con EACCES; la repetición autorizada usó solo
  loopback. No se ejecutó infraestructura real ni se modificó Flutter/producción.
  **Siguiente paso:** desplegar y recargar el histórico, descartando su caché local;
  las publicaciones que ya contienen `uploadedBy` no requieren otro traspaso ni
  migración. Confirmar agrupación por ID/nombre con A/B/C. Contrato y comprobaciones
  en la [guía frontend](./frontend-animal-transfer-foundations.md#responsable-en-historias-clínicas-históricas--bloque-341).
- **Ampliación de integración — bloque 338.** Guardada en `010d6ba`:
  búsqueda parcial por identificación en el endpoint de destinatarios;
  `reasonComment` obligatorio para solicitudes nuevas con `OTHER`;
  catálogo de rechazo con semilla automática y motivo común para todos
  los animales rechazados en la decisión. Código y comentario quedan
  ligados a la idempotencia, incluido el inicio de aceptación parcial.
  Las decisiones de clientes anteriores sin motivo de rechazo se conservan.
  La ficha/listados incorporan `ownerHistory` desde periodos existentes,
  separado de nombres y del enlace al histórico; la vista anterior se corta
  en su periodo. Los documentos nuevos guardan `uploadedBy` desde la cuenta
  autenticada; copias y traspasos lo conservan, el reemplazo adopta la
  procedencia del archivo nuevo. No se atribuyen archivos antiguos sin
  evidencia al dueño actual. Sin cambios de PDF, IA o descargas.
  **Validación:** 1033/1033 pruebas seleccionadas en 56 suites con servicios
  simulados, más 3/3 en la comprobación final del historial, incluida la
  ausencia de periodos sin fabricar V1. Build, compilación de arneses y
  ESLint focalizado correctos.
  Se conserva el formato previo del DTO de Animal y se validó con su regla
  de formato desactivada. No se afirma suite global verde. Sin infraestructura
  real, migración, despliegue ni modificaciones de Flutter.
  [Contrato actualizado](./frontend-animal-transfer-foundations.md#cambios-de-integración-del-bloque-338).
- **Validación.** 378 pruebas en 34 suites seleccionadas. El ensayo HTTP
  con Mongo y S3 simulados verificó foto y documento médico, copia visible
  con retraso, transferencia, descarga histórica, reintento idempotente
  y guarda de escritura para ambos dueños. 95/95 en la repetición final
  de captura y cierre. Build, ESLint focalizado y diff correctos.
  El alcance se limitó a código y dobles locales.
- **Preparación de índices en Lightsail.** El contenedor arrancó con
  `direct-s3`, `transfer-acceptance-mounted` y HTTP 200 en `/docs`. El
  inicializador reportó `INDEXES`, `animal_transfers` y código Mongo 14.
  El bloque **332** omite `unique` y `sparse` cuando el requisito no los
  declara. La prueba local reproduce que el driver serializaba esas opciones
  como BSON `null`. El arranque reutiliza índices equivalentes ya creados.
  39/39 pruebas en dos suites locales, build y ESLint focalizado correctos.
- **Inicio de aceptación en Lightsail.** El administrador confirmó
  `transfer-request-storage-prepared` y `transfer-acceptance-mounted`. El
  primer ensayo Flutter devolvió 503 en `POST /animal-transfers/{id}/decisions`
  el 17 de noviembre a las 14:23:56 (Bogotá), durante el inicio en Mongo.
  La causa exacta en Atlas sigue pendiente. El bloque **333** aplica en
  el inicio y la captura la compatibilidad ya usada para crear solicitudes:
  listar colecciones sin filtro remoto y verificar sus requisitos localmente.
  Añade `transfer-acceptance-start-unconfirmed` con fase y metadatos seguros.
  172/172 pruebas locales con servicios simulados, más 77/77 en la
  comprobación final de inicio y preparación. Build y ESLint correctos.
- **Documento médico en el primer traspaso.** Flutter confirmó un traspaso
  sin documentos. Con un PDF aprobado se observó 409 el 17 de noviembre
  a las 14:49:25 (Bogotá). El registro primario conservaba la clave de
  ingreso en `storageKey`, aunque la descarga ya usaba la ubicación final.
  El bloque **334** alinea ambas referencias en nuevas revisiones y
  conserva la limpieza del archivo de ingreso. Para documentos afectados,
  el archivo usa la ubicación final si las referencias coinciden en dueño,
  animal, documento y nombre. El cierre compara ambas claves almacenadas
  por separado y las actualiza junto con la propiedad.
  Pasaron 209 pruebas en siete suites, incluido el traspaso HTTP del
  PDF con la referencia anterior y su descarga histórica con S3 y
  Mongo simulados. Build y ESLint focalizado correctos.
- **Vista previa en solicitudes.** El usuario confirmó resuelto el caso del
  PDF. Flutter reportó un 403 al consultar la ficha de un animal de otro
  dueño para obtener su foto. El bloque **335** añade
  `animalProfilePictureUrl` opcional y firmado al detalle paginado.
  La consulta abarca los ítems visibles de solicitudes existentes y nuevas.
  Verifica el dueño y el prefijo de cada foto. Los ítems rechazados omiten
  la vista previa y los aceptados exponen la foto vigente solo al nuevo dueño.
  205 pruebas en cinco suites locales, incluidas dos páginas, acceso
  de terceros y una decisión parcial con firma simulada. Build y ESLint
  focalizado correctos.
- **Seguimiento pendiente — imagen y transferencia doble.** El bloque 335
  está publicado en la rama. Flutter aún debe comprobar fotos en cada
  página y aceptación de uno de dos animales con rechazo del restante.
  El 403 reportado correspondía a la ficha ajena. La vista previa ahora
  se obtiene del detalle. Pendiente resultado real de Flutter.
- **Animales del dueño anterior.** Decisión del 18 de noviembre. El
  bloque **336** conserva las fichas históricas verificadas en
  `GET /animals` y `GET /animals/owner/{id}` con
  `transferStatus: TRANSFERRED`, `readOnly` y enlace a su publicación.
  El resumen procede del expediente cerrado, incluyendo referencias
  autorizadas a sus fotos. Los cambios del nuevo dueño no lo actualizan.
  La ficha vigente y sus escrituras siguen comprobando el dueño actual.
  El listado propio expone `PENDING` o `PROCESSING` desde los claims.
  `isActive` conserva actividad/fallecimiento. La búsqueda para elegir
  animales sigue devolviendo los propios actuales.
  Pasaron 152 pruebas en cuatro suites locales, incluidas las tarjetas,
  rechazo de escritura, histórico inmutable y primer traspaso HTTP con
  Mongo/S3 simulados. Build y compilación de los arneses correctos.
  ESLint focalizado correcto. Se conserva el formato previo del DTO de
  Animal y se validó su código con la regla de formato desactivada.
- **Seguimiento pendiente — tarjeta del animal transferido.** Bloque 336
  publicado en la rama. Pendiente confirmar desde Flutter la tarjeta del
  dueño anterior, los estados y las descargas del histórico. La guía
  compartible se creó fuera del repositorio en
  `../guia-flutter-animal-transferido.md`.
- **Regreso al dueño anterior.** El bloque **337** habilita periodos
  sucesivos de `direct-s3` mediante la publicación anterior y su periodo
  activo. La cabecera y la decisión guardan el predecesor original. Las
  copias heredadas se leen por su revisión publicada y SHA-256. El regreso
  crea otra generación de destino y un periodo nuevo, con el mismo UUID
  del animal. Se conservan los recibos e históricos de las etapas previas.
  Validación: 819 pruebas seleccionadas en 32 suites, consolidando la
  regresión sin conexión y la pasada final HTTP de 123/123 en dos suites.
  Los casos con foto y PDF comprueban dueño 1 → dueño 2 → dueño 1,
  datos editados por el dueño intermedio, históricos y descargas de ambos,
  permisos de escritura, una sola tarjeta vigente y repetición sin copias
  ni escrituras adicionales. Un predecesor alterado rechaza el inicio sin
  efectos. Build, compilación de arneses, ESLint focalizado y diff correctos.
  Solo Mongo/S3 simulados; sin infraestructura, despliegue ni cambios en Flutter.
- **Seguimiento pendiente — devolución al dueño anterior.** Corregida y
  validada localmente en el bloque 337, incluida en la imagen actual.
  Pendiente confirmación real desde Flutter. Reutiliza la
  configuración `direct-s3` existente, sin nuevas variables ni servicios.
- **Siguiente paso.** Coordinar con Flutter la renovación de caché de catálogos
  y los ensayos de integración. Registrar los UUID con conflicto y revisar sus
  datos por separado; no borrar ni reconstruir periodos por inferencia.
  Confirmar que el contador de reinicios no vuelve a aumentar. Integrar
  los inputs de Otro, ambos catálogos, búsqueda por cédula,
  `ownerHistory` y agrupación por `uploadedBy`. Confirmar desde Flutter
  dueño 1 → dueño 2 → dueño 1. Siguen pendientes los ensayos de tarjeta
  histórica e imagen y transferencia doble. No hacen falta variables ni
  servicios AWS adicionales para este bloque; el ensayo AWS aislado continúa
  pendiente de un ambiente autorizado.
  [Contrato Flutter](./frontend-animal-transfer-foundations.md#compatibilidad-con-animales-y-diario).
- **Incidencia de preparación anterior.**
  Lightsail ejecutaba `0aabcb4` (merge de `3535c97`) en el ensayo de las 18:18 del
  16 de noviembre. `/verify` devolvió 200 y `POST /animal-transfers`
  devolvió `Transfer request collections must be prepared before use`.
  La consulta de solo lectura desde el contenedor confirmó que faltan
  las seis colecciones de `TRANSFER_REQUEST_MODELS` en la base efectiva.
  El bloqueo ocurrió antes de abrir la transacción. En el servidor comprobar
  la revisión activa, el evento `transfer-request-storage-prepared` y la creación de
  una solicitud. Si se registra `transfer-request-storage-preparation-failed`,
  revisar la fase y el código Mongo antes de reintentar.
  El arranque normal mantiene la aceptación y el histórico públicos
  deshabilitados. El ensayo con S3 privado real
  se aplaza hasta disponer de un entorno aislado y acceso autorizado.
  El ensayo en un bucket aislado y la configuración autorizada en el
  bucket actual son actividades independientes.
- El bloque **330** empaqueta el recolector Lambda de eventos S3 y
  conecta el puerto de acreditaciones a un emisor HTTPS autenticado.
  Usa los lectores, validadores y publicación existentes. El emisor real,
  sus perfiles activos y su informe de corte siguen siendo datos del
  despliegue. **70/70** en cinco suites locales. Build, empaquetado,
  ESLint y comprobación del ejecutable correctos. Sin cambios en AWS
  ni Lightsail. [Políticas y montaje](./application-map.md#aislamiento-y-eventos-de-s3).
- El bloque **329** verifica la revisión de origen del manifiesto y
  aplica retención `COMPLIANCE` a su versión exacta. Relee la versión
  antes de preparar copias y conserva la acreditación independiente.
  El runtime activo reanuda ítems iniciales desde la decisión guardada.
  El ensayo HTTP con S3 y Mongo simulados cambia el dueño de un animal
  con documento nuevo, conserva el histórico y confirma el reintento
  idempotente. **135/135** en ocho suites locales y **3/3** en la
  repetición focalizada del montaje y la aceptación. Build, ESLint,
  sintaxis CJS y diff --check correctos. El proveedor real
  de acreditaciones y el aislamiento de prefijos siguen pendientes.
- El bloque **328** ejecuta la preparación mediante un comando
  independiente con `status`, `start`, `advance` y detención
  auditada. Fija el bucket del trabajo, verifica la preparación del
  entorno y reutiliza el migrador existente. **99/99** en seis suites
  locales con dobles y **43/43** en la repetición focalizada. La ayuda
  del ejecutable compilado salió con 0 y el avance sin `--execute`
  con 2, ambos sin conexión. Build, ESLint y diff --check correctos.
  Sin acceso a AWS, Mongo o Lightsail. Procedimiento en la
  [guía de Lightsail](./animal-media-legacy-migration.md#ejecución-explícita-en-lightsail).
- El bloque **327** prepara documentos médicos aceptados en un trabajo
  explícito. Reutiliza versiones con retención suficiente o crea una copia
  nueva verificada. Consume el ticket en la transacción que actualiza las
  dos claves de almacenamiento. La descarga conserva ID, nombre y vigencia.
  **140/140** en ocho suites locales con dobles y **80/80** en la
  repetición focalizada con verificación de la solicitud firmada.
  Build, ESLint y diff --check correctos. Sin acceso a AWS, Mongo o Lightsail.
- El bloque **326** amplía el migrador interno de fotos y adjuntos con
  copias explícitas versionadas y retenidas. Admite orígenes sin VersionId
  y tickets antiguos ya sellados. La activación de la referencia consume
  el ticket de la misma definición en el checkpoint existente. Las
  cargas nuevas siguen por el protocolo ordinario. **114/114** en cinco
  suites locales con dobles. Build, ESLint y diff --check correctos. Sin
  migración ejecutada ni acceso a AWS, Mongo o Lightsail.
- El bloque **325** añade una consulta de versionado y Object Lock con
  la identidad del contenedor. La composición de S3 exige una fecha de
  retención explícita y la comprueba antes de preparar cada copia nueva.
  La verificación de versiones escritas conserva su evidencia independiente.
  **22/22** en tres suites locales con dobles. Build, ESLint, Prettier,
  sintaxis CJS y diff --check correctos. Sin ejecución en AWS, Atlas,
  Lightsail o Flutter.
- El bloque **324** permite configurar `media.complianceRetainUntil` en
  el transporte de copias de transferencias. Firma el modo y la fecha
  junto al checksum SHA-256 requerido por S3. El alcance se limita a los
  PUT de transferencias y conserva las comprobaciones sobre las versiones
  finalmente escritas. Las cargas ordinarias conservan su protocolo.
  **15/15** pruebas del transporte sin conexión. Build y ESLint correctos.
  Sin cambios en AWS ni Lightsail.
- El bloque **323** añade una fábrica real de adaptadores S3 y el archivo
  de entrada para montar en Lightsail. Reutiliza la configuración de medios
  y el lector de claves regionales. Configura el transporte, los lectores
  de versiones y la verificación del informe firmado. La evidencia de
  origen, destinos y controles queda a cargo de la autoridad del entorno.
  **82/82** en siete suites sin conexión, incluidas las verificaciones
  de compatibilidad de medios existentes. Build, ESLint, Prettier y
  sintaxis del módulo CJS correctos. Sin llamadas a AWS ni cambios en Lightsail.
  Al cerrar ese bloque faltaba la instrucción de retención por objeto.
  La validación exige `COMPLIANCE` en las versiones. Los pasos de montaje y
  las consultas de solo lectura quedan en la
  [composición alternativa](./application-map.md#composición-alternativa-con-acreditaciones-externas).
- El bloque **322** hace que `node dist/main` cargue la configuración de
  aceptación del período inicial cuando se define
  `TRANSFER_ACCEPTANCE_CONFIG_MODULE`. El módulo reutiliza la conexión
  Mongo y los servicios de captura y cierre del backend. Una configuración
  explícita inválida aborta el arranque con un mensaje acotado. La
  configuración ausente conserva el arranque habitual. **183/183** en
  cinco suites con dobles, incluido el enlace de proveedores de la
  aplicación y el flujo HTTP simulado. Build, compilación del arnés,
  ESLint y Prettier correctos. El ejecutable compilado rechazó una ruta
  inválida antes de abrir conexiones. [Composición alternativa](./application-map.md#composición-alternativa-con-acreditaciones-externas).
- El bloque **321** verifica el manifiesto completo antes de copiar y
  coordina el envío histórico, temporal y final de cada archivo. Solo
  inicia intentos ausentes y usa los dispatchers con permisos originales.
  Un permiso guardado lleva a publicación y reconciliación, incluso
  tras perder la respuesta. Si falta la evidencia, el ítem queda
  `PROCESSING`. Un intento declarado sin permiso queda para recuperación
  explícita. Se validaron las tres copias automáticas, el cambio de dueño
  y el histórico en local, además de la espera del informe final y su
  repetición sin nuevos envíos. **179/179** en cuatro suites con Mongo
  y S3 simulados, más una comprobación focalizada que resolvió los
  proveedores de la composición sin acceder a S3. Build, compilación
  del arnés, ESLint y Prettier correctos. La configuración real y la
  reanudación programada quedan pendientes.
- El bloque **320** conecta la captura, manifiesto, proyección, corte y
  cierre del período inicial al continuador de aceptación. Retoma la
  revisión de captura guardada y espera si el proveedor informa copias
  pendientes. Reutiliza la acreditación recuperada por el alcance exacto.
  Tras la respuesta perdida del cierre, verifica el recibo y la publicación
  antes de terminar sin repetir copias, escrituras ni avisos. El ensayo
  usa las copias reconciliadas del arnés y mantiene el rechazo del otro
  animal en la selección parcial. **179/179** en cuatro suites con Mongo
  y S3 simulados. Build, compilación del arnés y ESLint correctos. El
  arranque de producción aún requiere el proveedor operativo. El 409
  público sigue vigente.
- El bloque **319** añade el montaje opt-in con `bootstrap(transferRuntime)`
  y la misma configuración base de `AppModule` y de HTTP. Después de confirmar
  la decisión, entrega cada ítem aceptado al continuador provisto por el
  entorno. El arranque sin esa composición conserva el 409. Si falla la
  continuación tras el commit, el POST devuelve 503 y permite recuperar
  con la misma selección y clave. El arnés monta esa composición con
  servicios externos simulados y usa las operaciones existentes de
  captura, copia y cierre. Verifica aceptación total y parcial, cambio
  de dueño, descarga histórica y reintento sin duplicados.
  **209/209** en cinco suites y **116/116** en la repetición focalizada
  del arranque. Build, compilación del arnés y ESLint correctos.
  El continuador operativo y sus evidencias para Lightsail quedan pendientes.
- El bloque **318** persiste raza, sexo y edad por ítem al crear una solicitud
  y los devuelve en el detalle para sus participantes. Edad en meses
  cumplidos o rango aproximado, según los datos existentes. Las solicitudes
  anteriores conservan el resumen original. El 403 de la ficha ajena
  corresponde a la política de acceso del dueño actual. **70/70** en tres
  suites locales con dobles. Verificados Swagger, serialización Mongoose
  sin conexión, build, compilación del arnés, ESLint y Prettier. Contrato en la
  [guía Flutter](./frontend-animal-transfer-foundations.md#solicitudes-pendientes-disponibles-bloque-54).
- El bloque **317** prepara al arrancar el módulo las seis colecciones
  de solicitudes y los siete índices secundarios. Usa la conexión normal,
  consulta metadatos sin filtro, reutiliza índices compatibles y añade
  únicamente lo que falta. El preflight HTTP sigue verificando las
  colecciones antes de abrir sesión y el seeder de catálogos carga los
  motivos. Si falla la preparación, registra metadatos seguros y el
  resto del backend puede arrancar. **120/120** en seis suites locales
  con dobles, incluido el arranque de Nest, un segundo arranque y una
  creación concurrente de la colección. Build y compilación del arnés
  correctos. Validación en Atlas pendiente.
- El bloque **316** ubicó el 503 de las 17:45 de Colombia en
  `listCollections` (`COLLECTIONS`, código 8000), antes de abrir la
  sesión de creación. La hipótesis es el filtro `$in`. El backend
  solicita metadatos sin ese filtro y valida localmente las mismas seis
  colecciones y sus tipos. No cambia el contrato HTTP ni crea colecciones.
  **78/78** en cuatro suites con dobles, incluida una regresión que
  simula el rechazo del filtro. Build, compilación del arnés, ESLint,
  Prettier y diff --check correctos. Validación en Atlas pendiente.
  [Incidencia de filtros en Atlas](https://jira.mongodb.org/browse/RUBY-1825).
- El bloque **315** cambia a cinco dígitos el OTP de transferencias por
  correo y SMS, incluido el reenvío. La aplicación, el DTO y Swagger
  usan el mismo formato. Un desafío anterior de seis dígitos pendiente
  de validar se reemplaza con reenvío bajo la cuota existente. La prueba
  `proof` emitida al verificar conserva su formato y vigencia. **100/100**
  en seis suites locales con dobles, incluido el diagnóstico del 503.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de OTP para Flutter](./frontend-animal-transfer-foundations.md#otp-de-transferencias-disponible-bloque-53).
- El bloque **314** revisó el 503 de `POST /animal-transfers` reportado
  desde `animalrecord.app`. Los logs aportados muestran un envío de SMS.
  Queda por confirmar `/verify`, la persistencia de esa solicitud y la
  causa del 503. El adaptador registra ahora en local la última fase
  observada y metadatos seguros de Mongo, conservando el contrato HTTP.
  **79/79** en cinco suites con dobles. Build, compilación del arnés,
  ESLint, Prettier y diff --check correctos.
  [Versión desplegada](./application-map.md#despliegue-y-almacenamiento).
- El bloque **313** recupera la selección del cierre desde una única
  acreditación válida y el comprobante si el cambio de dueño ya se
  confirmó. En el ensayo con uno y dos animales se pierden ambas
  respuestas. El reintento HTTP de aceptación parcial devuelve el
  resultado final sin duplicar escrituras ni avisos. El comprobante
  se consulta también tras vencer el horizonte. **167/167** en cuatro
  suites con dobles. Repetición focalizada del cierre **90/90**. Build,
  compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Guía para Flutter](./frontend-animal-transfer-foundations.md#contenido-de-la-entrega-final-para-flutter).
- El bloque **312** recupera el manifiesto y el intento de copia exacto
  desde el selector sellado con una consulta de solo lectura. El ensayo
  recupera el permiso de histórico, staging y final bajo la reserva
  original. Cubre permiso histórico tras respuesta perdida y revocación,
  y copia final reconciliada con la selección recuperada y el informe
  archivado. **449/449** en tres suites con dobles. Build, compilación
  del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de reanudación](./ownership-archive-preparation.md#reanudación-de-una-copia-por-ítem-bloque-312).
- El bloque **311** recupera el selector de captura inicial de un ítem
  `PROCESSING` a partir del destinatario y los IDs de solicitud e ítem.
  Usa la versión de la decisión original aunque avance otro animal y la
  última revisión de la cabecera bajo su reserva original. La consulta
  es de solo lectura. La validación cubre respuesta de captura perdida,
  cambio de reserva, período cerrado y uso desde el módulo del ensayo.
  **553/553** en seis suites con dobles. Build, compilación del arnés,
  ESLint, Prettier y diff --check correctos.
  [Contrato de captura](./ownership-archive-capture.md#alcance-disponible).
- El bloque **310** probó en una sola instancia HTTP local la decisión
  parcial, su reintento, el estado final y el histórico del remitente.
  El histórico está vacío antes del cierre. Tras publicar, la prueba
  pagina el detalle y descarga los bytes usando identificadores de las
  respuestas HTTP. Verificó el rechazo de acceso al destinatario y el
  corte de la descarga si los bytes se corrompen. **111/111** en dos
  suites con autenticación, Mongo y S3 simulados. Compilación del arnés,
  ESLint, Prettier y diff --check correctos. La guía precisa que `path`
  es opcional en las referencias históricas.
  [Contrato del histórico](./frontend-animal-transfer-foundations.md#contrato-http-del-histórico-para-el-ensayo-local).
- El bloque **309** conectó el registro del corte inicial con el cierre
  transaccional y la consulta de su comprobante. En los ensayos de uno y
  dos animales, el comprobante aparece tras el commit. Al perder su
  respuesta, el reintento devuelve el mismo recibo sin nuevas escrituras
  ni lecturas de S3. El detalle HTTP del ensayo muestra la aceptación
  parcial y conserva el contrato público de respuesta. **290/290** en
  cuatro suites con dobles. Build, compilación del arnés, ESLint,
  Prettier y diff --check correctos.
  [Contrato del cierre](./animal-transfer-stable-s3-cut.md#confirmación-del-cierre-del-período-inicial-bloque-229).
- El bloque **308** conectó la selección del expediente con el productor
  y el registro del corte inicial bajo la reserva original. El módulo
  reusa las guardas del adaptador y exige el alcance auditado y el productor
  explícito. En los ensayos de uno y dos animales, un alcance distinto
  conserva el estado e impide abrir S3. El registro válido conserva el
  dueño y el estado `PROCESSING` hasta el cierre. **290/290** en cuatro
  suites con dobles. Build, compilación del arnés, ESLint y Prettier correctos.
  [Contrato del corte](./animal-transfer-stable-s3-cut.md#producción-de-evidencia-para-el-corte-inicial-bloque-237).
- El bloque **307** conectó las versiones finales, los registros
  `PREPARED` y la proyección privada del destinatario en el módulo
  interno. El preparador verifica el manifiesto completo antes de
  registrar y construye la ficha, el diario y los documentos a partir
  de los registros revalidados. El ensayo recupera el registro al perder
  la respuesta del commit y conserva la propiedad original hasta el
  cierre. Un manifiesto distinto bloquea el paso. **209/209** en cinco
  suites focalizadas con Mongo y S3 simulados. Build, compilación del
  arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de proyección](./ownership-archive-recipient-projection.md#proyección-desde-el-manifiesto-sellado-por-ítem-bloque-173).
- El bloque **306** conectó la preparación, custodia, permiso, envío y
  reconciliación de la copia final. La definición se deriva de la versión
  temporal registrada bajo la reserva original. El ensayo de uno y dos
  animales monta la fábrica final y el reconciliador del módulo. Verifica
  una sola escritura final cuando se pierde la respuesta de S3 y recupera
  la versión exacta con el informe archivado, sin otro GET al repetir.
  **476/476** en cuatro suites con Mongo y S3 simulados. Build, compilación
  del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de copia final](./ownership-archive-preparation.md#custodia-permiso-y-reconciliación-del-put-final-bloque-169).
- El bloque **305** conectó el permiso y el envío único de staging al
  módulo interno. El store recibe la comprobación del artefacto abierto
  para la transacción de ese permiso. El ensayo pierde el acuse de un
  commit y comprueba cero envíos. En otro caso el PUT almacena los bytes
  pese a perder la respuesta, y la reconciliación guarda la versión
  exacta desde el informe archivado. El replay no relee el archivo ni
  vuelve a enviar. **476/476** en cuatro suites con Mongo y S3
  simulados. Build, compilación del arnés, ESLint, Prettier y
  diff --check correctos.
  [Contrato de staging](./ownership-archive-preparation.md#delegación-única-del-put-de-staging-bloque-164).
- El bloque **304** conectó la versión histórica reconciliada con la
  preparación del intento temporal y la custodia de sus bytes. El
  intento candidato se deriva del registro persistido en la transacción
  de intención. La declaración coteja la acreditación específica del
  destino y el sello lee la versión histórica exacta. Preparación,
  declaración y sellado conservan `NOT_AUTHORIZED`. **445/445** en
  tres suites con Mongo y S3 simulados. Build, compilación del arnés,
  ESLint, Prettier y diff --check correctos.
  [Contrato de staging](./ownership-archive-preparation.md#preparación-de-staging-desde-la-versión-histórica-v2-bloque-158).
- El bloque **303** conectó la publicación del informe independiente y
  la reconciliación de la versión exacta con el módulo interno. Usa el
  mismo store de intentos y clientes de almacenamiento explícitos.
  Las operaciones se invocan por separado. Si el evento aún falta,
  la publicación devuelve ausencia. Al recuperar un registro confirmado
  tras perder su respuesta, la reconciliación reutiliza el mismo informe
  sin otra lectura de almacenamiento. **474/474** en cuatro suites con
  Mongo y S3 simulados. Build, compilación del arnés, ESLint, Prettier y
  diff --check correctos.
  [Contrato de reconciliación](./animal-transfer-stable-s3-cut.md#reconciliación-desde-el-recibo-del-informe-bloque-266).
- El bloque **302** conectó el permiso y el envío histórico V2 al módulo
  interno. El llamador aporta la custodia y el transporte y crea una
  instancia de un solo uso. La evidencia enlaza el cuerpo abierto y el
  request exacto en la transacción del permiso. El ensayo comprueba un
  único envío tras confirmar `MAY_RUN`, cero envíos si se pierde el acuse
  del commit y rechazo al intentar delegar con otra instancia.
  **443/443** en tres suites con Mongo y S3 simulados. Build, compilación
  del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de envío](./ownership-archive-preparation.md#delegación-única-del-put-histórico-v2-bloque-154).
- El bloque **301** conectó al módulo interno el preparador de protección
  del destino histórico con un lector explícito de acreditaciones.
  El ensayo comprueba ausencia del reporte, registro bajo una generación
  separada de controles y evaluación de la ventana con los controles
  vigentes. El registro y la evaluación conservan `NOT_AUTHORIZED`.
  **441/441** en tres suites focalizadas con Mongo y S3 simulados.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de destino](./animal-transfer-stable-s3-cut.md#contrato-del-productor-de-protección-del-destino-bloque-149).
- El bloque **300** conectó el sellado del cuerpo histórico y la
  declaración PUT V2 al módulo interno. El sello y los metadatos quedan
  en manos del llamador antes de registrar el intento. Ante una respuesta
  perdida, el ensayo recupera el mismo intento con la revisión vigente
  de la puerta, sin releer el origen ni reemplazar el artefacto. El
  intento queda `INTENDED`, sin permiso de envío. **487/487** en cuatro
  suites con Mongo y S3 simulados. Build, compilación del arnés, ESLint,
  Prettier y diff --check correctos.
  [Contrato de declaración](./ownership-archive-preparation.md#declaración-y-evidencia-del-put-v2-bloque-144).
- El bloque **299** conectó la retención y el perfil de lectura de la
  versión original con el módulo interno. El caso local con S3 simulado
  registra las dos observaciones antes de preparar el artefacto histórico.
  Si falla la segunda lectura, el reintento reutiliza el reporte de
  retención y completa el perfil bajo la reserva original. El replay
  conserva el alcance observacional. **486/486** en cuatro suites.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato de origen](./ownership-archive-preparation.md#persistencia-del-conjunto-de-origen-bloque-116).
- El bloque **298** conectó el manifiesto guardado con la intención
  histórica y la verificación del origen por archivo. Valida pertenencia
  y digest persistido antes de registrar la intención. Relee la identidad
  antes de registrar la verificación de bytes. Repetir reutiliza la
  observación sin volver a leer el objeto. El ensayo con S3 simulado usa
  el nuevo proveedor interno. El paso sigue siendo previo al permiso de
  copia y al cambio de dueño. **502/502** en cuatro suites focalizadas.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato del origen](./ownership-archive-preparation.md#persistencia-de-la-observación-de-origen-bloque-86).
- El bloque **297** conectó la captura sellada con la preparación del
  manifiesto en el módulo interno. La preparación obtiene el sello
  desde el selector exacto y guarda un digest bajo la reserva original.
  El replay conserva el digest y vuelve a cercar la reserva sin recorrer
  las filas. Un selector atrasado falla antes del recorrido. El ensayo
  de aceptación y consulta histórica utiliza la composición del módulo
  con Mongo y S3 simulados. El digest no concede copias ni autoriza el
  cambio de dueño. **485/485** en cuatro suites focalizadas. Build,
  compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato del manifiesto](./ownership-archive-preparation.md#persistencia-del-digest-observado-bloque-83).
- El bloque **296** incorporó el contrato HTTP local para listar períodos
  propios, paginar el detalle y descargar la versión histórica exacta.
  El nuevo controlador usa los lectores existentes y se monta explícitamente
  en el arnés. El ensayo de aceptación parcial comprobó acceso exclusivo
  del dueño anterior, consulta sin escrituras, foto con bytes exactos y
  cierre de la respuesta ante corrupción después de empezar la descarga.
  **190/190** en cuatro suites. Build, compilación del arnés, ESLint,
  Prettier y diff --check correctos. HTTP en localhost con autenticación,
  Mongo y S3 simulados.
  [Contrato del histórico](./frontend-animal-transfer-foundations.md#contrato-http-del-histórico-para-el-ensayo-local).
- El bloque **295** validó el contrato HTTP de aceptación con el proveedor
  explícito en el arnés. La ruta de decisiones devuelve el resumen vigente
  (200) y conserva el detalle paginado existente. Se probó inicio nuevo,
  respuesta perdida, aceptación parcial mediante el cierre con S3 simulado,
  repetición terminal, cursor obsoleto y cambio de selección. Sin el proveedor,
  la ruta pública sigue devolviendo 409 para una selección no vacía.
  **190/190** en cuatro suites, compilación del backend y del arnés, ESLint,
  Prettier y diff --check correctos. Solo HTTP en localhost y dobles de
  autenticación, Mongo y S3.
  [Contrato del ensayo](./frontend-animal-transfer-foundations.md#contrato-http-de-aceptación-para-el-ensayo-local).
- El bloque **294** amplió el ensayo a dos animales y seleccionó solo
  el segundo. La solicitud terminó en `PARTIALLY_ACCEPTED`. El aceptado
  cambió de dueño y tuvo un histórico de solo lectura con su foto. El
  rechazado conservó dueño, foto y período activo y liberó la
  exclusividad de solicitud. Tras perder el acuse del cierre, repetir
  la decisión y recuperar el recibo no duplicó efectos. Reutilizar la
  misma clave con la selección invertida produjo conflicto. **223/223**
  en cinco suites con Mongo y S3 simulados. Compilación del arnés,
  ESLint, Prettier y diff --check correctos. Solo pruebas y documentación.
- El bloque **293** conectó el productor de informes y la cobertura al
  ensayo de un animal. Cada informe partió del permiso persistido y cotejó
  notificación, marcador, versión, SHA-256 y retención simulados. Sin el
  evento final, no se emitió informe ni se volvió a leer o escribir el
  objeto. El colector releyó los tres informes y el emisor firmó la
  cobertura que consumió el cierre interno. **655/655** en seis suites
  focalizadas, compilación del arnés, ESLint, Prettier y diff --check
  correctos. Mongo, S3 e inventario simulados. Solo pruebas y documentación.
  [Caso local](../test/animal-transfer/infrastructure/transfer-item-capture-mongo.spec.ts#L1220).
- El bloque **292** ejecutó los PUT histórico, staging y final de una foto
  desde el manifiesto sellado. Los tres permisos se registraron bajo la
  reserva original. Se simuló la pérdida de la respuesta del PUT final
  después de guardar el objeto. La reconciliación por versión exacta y su
  repetición recuperaron el resultado sin otro envío ni otro GET al repetir.
  Se corrigió el retorno temprano que omitía persistir la intención y la
  declaración del PUT final. El caso completó el cierre interno y la lectura
  histórica con Mongo, S3 y evidencia de la autoridad simulados. **746/746**
  en 11 suites. Build, compilación del arnés, ESLint, Prettier y diff --check
  correctos. Sin `copyBatch` ni cambios de contrato HTTP. La aceptación
  pública sigue deshabilitada.
- El bloque **291** ejecutó `TransferItemCapture.advance` con la captura y
  preparación existentes. Generó la ficha, el diario y el manifiesto de
  la foto desde los registros de origen bajo la reserva original. Repetir
  una revisión anterior no inició otra página. `CAPTURE_SEALED` conservó
  el dueño y el ítem `PROCESSING`, sin copiar ni autorizar el cierre.
  El ensayo continuó hasta el cambio de dueño, el histórico y el replay
  con copias reconciliadas sembradas. **263/263** en siete suites con
  Mongo y S3 simulados. Compilación del arnés, ESLint, Prettier y diff
  --check correctos. La aceptación pública sigue deshabilitada.
- El bloque **290** ensayó la aceptación interna de una solicitud con un
  animal y una foto. El destinatario quedó como dueño con una referencia
  activa distinta y el dueño anterior pudo consultar y descargar su
  histórico de solo lectura. Tras perder el acuse del cierre, repetir la
  decisión y releer el recibo conservó períodos, archivo, eventos y avisos
  sin escrituras ni lecturas S3 adicionales. **222/222** en cinco suites
  focalizadas. Compilación del arnés, ESLint, Prettier y diff --check
  correctos. Mongo y S3 simulados con captura y copias reconciliadas
  sembradas. La aceptación HTTP y el histórico público siguen pendientes.
- El bloque **289** consolidó la entrega a Flutter con los ajustes de
  archivos, el flujo público hasta rechazo total, la aceptación y el
  histórico pendientes y los ensayos de AWS. Se verificó el contrato
  sobre `376fa4f` y pasaron **49/49** casos HTTP en tres suites locales de
  solicitudes, OTP y avisos con dobles. Solo cambió documentación.
  [Entrega de integración](./frontend-animal-transfer-foundations.md#contenido-de-la-entrega-final-para-flutter).
- El bloque **288** validó **177/177** casos en diez suites focalizadas con
  S3 simulado y datos de prueba. Se cubrieron emisión, confirmación, copia
  y descarga, permisos, confirmación interrumpida y el flujo de avatar y
  PDF. Se amplió la cobertura del contrato de avatar y del adaptador S3
  médico. ESLint, Prettier y diff --check correctos. Solo cambiaron
  pruebas y documentación.
  [Comprobaciones para Flutter](./frontend-animal-transfer-foundations.md#comprobaciones-de-archivos-al-integrar-flutter).
- **Entorno actual.** La consola muestra la instancia Ubuntu
  `animal-record-server` en ejecución en Lightsail, Virginia, zona A.
  El responsable del proyecto administra AWS.
  Confirma que funcionan la carga de imágenes y documentos, el
  procesamiento de documentos con Bedrock y su almacenamiento en S3.
  Docker confirma el commit desplegado `98e434a` de `main` y Watchtower
  con intervalo de cinco minutos y `--cleanup`. Transferencias sigue en
  su rama. S3 muestra versionado deshabilitado y una política de lectura
  pública para todos los objetos. El bloqueo público está desactivado
  en el bucket y en la cuenta. El administrador confirmó que el backend
  usa la clave del usuario con permisos administrativos. Falta identificar
  otros escritores y preparar la entrega privada de archivos conservando
  la compatibilidad de fotos y adjuntos.
  [Despliegue y almacenamiento](./application-map.md#despliegue-y-almacenamiento).
- El bloque **287** parte de `686779c` con los cambios locales previos.
  El adaptador compartido incorpora el token de sesión AWS al firmar PUT
  y GET. Se verificó la firma con el SDK y credenciales ficticias, con
  **37/37** pruebas focalizadas. Build, ESLint y Prettier correctos.
  El ensayo real queda pendiente del nombre y la región del bucket
  privado, una sesión temporal restringida y autorización específica.
  La corrida usa solo archivos ficticios y excluye producción y Flutter.
  [Alcance del ensayo](./animal-media-upload-isolation.md#ensayo-del-backend-en-un-bucket-privado-de-prueba).
- El bloque **286** comparó el backend desplegado `98e434a` con
  `686779c` y los cambios locales del bloque 285. El bucket compartido
  sirve también avatares mediante URLs directas. El SDK firmó localmente
  el PUT de avatar y los GET de foto y PDF con credenciales ficticias.
  Build y compilación del arnés correctos. El barrido general tuvo
  **155/167** suites aprobadas. Se corrigieron cuatro pruebas de
  transferencias y pasaron **148/148** en su repetición focalizada.
  Persisten ocho suites heredadas fallidas de autenticación, usuario,
  animal y JWT. El backend entregará al equipo de Flutter y su asistente
  un documento final con los ajustes de pantallas existentes, el flujo
  seguro de traspaso y ejemplos del contrato HTTP validado.
  [Contenido de la entrega](./frontend-animal-transfer-foundations.md#contenido-de-la-entrega-final-para-flutter).
  [Comparación de flujos](./application-map.md#compatibilidad-con-el-backend-desplegado).
- El bloque **285** parte de `686779c` y conserva las notas locales del
  entorno. El dueño actual puede pedir enlaces temporales de foto y
  adjuntos por rutas nuevas. Las respuestas existentes de ficha, diario
  y confirmación conservan su formato. **36/36** en dos suites locales
  con almacenamiento simulado. Build, ESLint, Prettier y diff --check
  correctos. El contrato se entrega al equipo que mantiene Flutter. La
  validación del backend con un bucket privado de prueba queda pendiente
  antes de cambiar producción. La aceptación pública sigue deshabilitada.
  [Contrato](./frontend-animal-transfer-foundations.md#lectura-autorizada-de-fotos-y-adjuntos-bloque-285).
- El bloque **284** validó **2/2** casos médicos corregidos sobre
  `9cad85b` con dos clientes de MongoDB 8.0.34 local y S3 simulado.
  Confirmó el documento activo del destinatario, el historial del dueño
  anterior y el bloqueo por análisis pendiente. Bases y contenedor
  eliminados, puerto libre y autorización cerrada. Queda por identificar
  quién puede escribir en S3 para preparar el ensayo AWS. La aceptación
  pública permanece deshabilitada.
  [Evidencia](./validation/transfer-initial-medical-cut-mongo-283.json#L65).
- El bloque **283** ejecutó los dos casos autorizados en Mongo local sobre
  `4c688e1`. **1/2** pasó. El análisis pendiente bloqueó el cierre y el
  caso exitoso se detuvo al comparar el documento vivo con la captura
  sintética. El arnés local ahora captura el documento que devuelve el
  lector de Mongo. Se verificaron la eliminación de las dos bases y del
  contenedor y el puerto libre. La autorización de esa corrida se cerró.
  [Evidencia](./validation/transfer-initial-medical-cut-mongo-283.json).
- El bloque **282** parte de `d38f376` con árbol e índice limpios.
  El arnés Mongo opt-in incorpora los dos casos médicos del bloque 281
  con dos clientes, archivos ficticios y S3 simulado. **84/84** en la
  suite focalizada sin conexión. Compilación, detección de la suite de
  integración, ESLint, Prettier y diff --check correctos. La ejecución
  de los dos casos en Mongo local requiere autorización específica.
  [Escenarios](./animal-transfer-stable-s3-cut.md#ensayo-del-corte-inicial-con-un-documento-médico-bloque-281).
- El bloque **281** parte de `24e551b` en `codex/animal-transfer-planning`
  y conserva la nota local del entorno. Con dobles, el primer traspaso
  conserva el documento médico en el histórico y cambia dueño y referencias
  de la copia activa. Un análisis pendiente impide el cierre. **847/847**
  sin conexión en 18 suites. Compilación del arnés, ESLint, Prettier y
  diff --check correctos. Siguiente paso local, llevar ambos casos al
  arnés opt-in con Mongo y archivos sintéticos.
  [Escenarios](./animal-transfer-stable-s3-cut.md#ensayo-del-corte-inicial-con-un-documento-médico-bloque-281).
- El bloque **280** parte de `72bc6d0` en `codex/animal-transfer-planning`
  con árbol e índice limpios. `verify` devuelve la clave y el identificador
  de versión de la misma lectura que valida la firma, para cotejarlos con
  el recibo de publicación. **211/211** sin conexión en dos suites. Build,
  compilación del arnés, ESLint, Prettier y diff --check correctos. Falta
  recibir el paquete de la autoridad para el `preflight` real.
  [Verificación](./animal-transfer-stable-s3-cut.md#verificación-operativa-del-informe-firmado-bloque-277).
- El bloque **279** parte de `356404b` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Quedan documentadas las claves exactas por
  huella, los permisos por comando y los resultados que debe registrar el
  ensayo. Se cotejaron los adaptadores y la documentación de S3. Falta
  recibir el paquete y confirmar los destinos e identidades reales antes
  de pedir autorización. Sin cambios de código.
  [Destinos y permisos](./animal-transfer-stable-s3-cut.md#destinos-y-permisos-del-ensayo-de-cobertura-bloque-279).
- El bloque **278** parte de `597f12c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. `preflight` coteja el alcance, censo fijado,
  inventario y hallazgos desde archivos locales con los validadores del
  colector. **129/129** sin conexión. Build, compilación del arnés, ESLint,
  Prettier, ayuda de CLI y diff --check correctos. El paquete de la
  autoridad sigue pendiente. Al recibirlo,
  comprobar su coherencia y fijar destinos y permisos antes de solicitar
  autorización específica para el ensayo AWS.
  [Contrato](./animal-transfer-stable-s3-cut.md#revisión-local-del-paquete-de-la-autoridad-bloque-278).
- El bloque **277** parte de `870d3db` en `codex/animal-transfer-planning`
  con árbol e índice limpios. `verify` comprueba el informe firmado inicial
  o posterior con el lector del backend y devuelve las huellas y la vigencia.
  **127/127** sin conexión. Build, compilación del arnés, ESLint, Prettier
  y ayuda de CLI correctos. El ensayo AWS sigue pendiente del paquete de la
  autoridad, los destinos, los permisos y la autorización específica.
  [Contrato](./animal-transfer-stable-s3-cut.md#verificación-operativa-del-informe-firmado-bloque-277).
- El bloque **276** parte de `d03e69e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El comando `collect` coteja la constancia
  firmada y archiva el par validado desde un bucket de entrada separado.
  El ensayo de punta a punta usa los tres comandos con almacenamiento
  simulado. El paquete operativo sigue pendiente.
  **124/124** sin conexión. Build, compilación del arnés, ESLint, Prettier,
  ayuda de CLI y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#entrada-operativa-del-colector-bloque-276).
- El bloque **275** parte de `e3d717a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El ensayo sin conexión enlaza el censo, la
  publicación de completitud, el colector y el lector del informe final.
  El informe queda ausente si falta el hallazgo de un escritor retirado.
  **122/122** sin conexión tras alinear la vigencia de los datos de prueba.
  ESLint, Prettier y diff --check correctos.
  [Preparación del ensayo](./animal-transfer-stable-s3-cut.md#ensayo-de-punta-a-punta-del-censo-y-la-cobertura-bloque-275).
- El bloque **274** parte de `2b41df4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El comando interno `publish-completeness`
  lee el censo versionado fijado por la autoridad, comprueba su huella y
  publica la constancia mediante el emisor existente.
  **120/120** sin conexión. Build, compilación del arnés, ESLint, Prettier,
  ayuda de CLI y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#lectura-operativa-del-censo-fijado-bloque-274).
- El bloque **273** parte de `ce7fd87` en `codex/animal-transfer-planning`
  con árbol e índice limpios. La entrada del emisor fija alcance, controles
  y vigencia, y exige evidencia independiente para despliegues activos y
  retirados, URL antiguas y permisos previos, incluso si el censo está vacío.
  **117/117** sin conexión. Build, compilación del arnés, ESLint, Prettier
  y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#respaldo-del-censo-de-escritores-bloque-273).
- El bloque **272** parte de `c0474de` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El emisor firma el censo independiente y el
  publicador confirma la versión con creación condicional. El lector y el
  colector reutilizan el contrato del bloque 271.
  **108/108** sin conexión. Build, compilación del arnés, ESLint, Prettier
  y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#emisión-y-publicación-de-constancias-de-completitud-bloque-272).
- El bloque **271** parte de `df9869f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El lector valida la constancia versionada de
  despliegues y capacidades previas con Ed25519, emisor y controles fijados.
  Se conecta al colector existente. Falta la emisión en el entorno.
  **104/104** sin conexión. Build, compilación del arnés, ESLint, Prettier
  y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#lectura-de-constancias-firmadas-de-completitud-bloque-271).
- El bloque **270** parte de `74fa527` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El colector exige el cotejo independiente de
  `applicationDeployments` y `priorCapabilities` antes de archivar.
  Conserva el formato firmado y queda pendiente conectar una autoridad real.
  **93/93** sin conexión. Build, compilación del arnés, ESLint, Prettier
  y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#cotejo-independiente-del-censo-antes-de-archivar-bloque-270).
- El bloque **269** parte de `f2b2e51` y delimita la evidencia faltante
  por grupo del corte estable. El faltante inmediato es la fuente
  independiente de completitud para despliegues y capacidades previas.
  **3/3** pruebas focalizadas sin conexión y diff --check correcto.
  Sin cambios de runtime.
  [Brechas y orden de integración](./animal-transfer-stable-s3-cut.md#brechas-de-cobertura-para-escritores-antiguos-y-externos-bloque-269).
- El bloque **268** validó **2/2** casos focalizados en Mongo local sobre
  `d75ac67` con la corrección local, tras **1/2** en la primera corrida.
  El adaptador retenido reutiliza la copia estructural de los registros
  iniciales y conserva el cotejo estricto. **368/368** en tres suites sin
  conexión. Build, compilación del arnés, ESLint, Prettier y diff --check
  correctos. Se limpiaron las cuatro bases y ambos contenedores.
  [Evidencia](./validation/transfer-retained-put-evidence-mongo-268.json).
- El bloque **267** parte de `b104b32` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El arnés de aceptación añade dos casos para
  publicación y reconciliación del PUT final retenido con S3 simulado.
  Comprueba el epoch original y la recuperación desde otro cliente tras
  perder la respuesta del commit. Arnés compilado, ESLint, Prettier y
  diff --check correctos. **29/29** en la suite sin conexión. Ejecución
  Mongo pendiente.
  [Alcance](./animal-transfer-stable-s3-cut.md#ensayo-mongo-de-publicación-y-reconciliación-bloque-267).
- El bloque **266** parte de `4623a3b` en `codex/animal-transfer-planning`
  con árbol e índice limpios. La reconciliación recibe el hash del informe
  publicado, relee el permiso original y usa el reconciliador correspondiente
  para registrar la versión exacta. La repetición conserva la observación
  guardada. **416/416** en tres suites sin conexión. Build, compilación del
  arnés, ESLint, Prettier y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#reconciliación-desde-el-recibo-del-informe-bloque-266).
- El bloque **265** parte de `6cdfde4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. La operación interna selecciona un permiso
  registrado, coteja el evento S3 y verifica la versión antes de publicar
  y devolver el recibo del informe. **125/125** en tres suites sin conexión.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#publicación-interna-desde-el-permiso-original-bloque-265).
- El bloque **264** parte de `02e9a23` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El selector reconstruye el permiso inicial o
  retenido con las lecturas de reconciliación. El productor puede cotejar
  el evento archivado y el marcador de la versión exacta para los seis
  protocolos. **395/395** en cinco suites sin conexión. Build, compilación
  del arnés, ESLint, Prettier y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#correlación-de-eventos-con-permisos-iniciales-y-retenidos-bloque-264).
- El bloque **263** parte de `1a593a5` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Los seis despachadores de PUT inicial y
  retenido firman un marcador por solicitud y guardan su hash en el permiso
  antes de delegar. Los permisos anteriores conservan su hash y lectura.
  **460/460** en seis suites sin conexión tras ajustar el tipo del doble de
  transporte. Build, compilación del arnés, ESLint, Prettier y diff --check
  correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#marcador-de-auditoría-en-permisos-iniciales-y-retenidos-bloque-263).
- El bloque **262** parte de `d202aa0` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El productor coteja el permiso y la versión
  informada por una autoridad independiente, verifica bytes y retención y
  publica con creación condicional para los seis protocolos existentes.
  **126/126** en tres suites sin conexión. Build, compilación del arnés,
  ESLint, Prettier y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#producción-y-publicación-de-informes-de-versión-bloque-262).
- El bloque **261** parte de `9ffd9cf` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Captura exporta las observaciones iniciales
  por permiso. El colector relee sus informes y coteja bytes y retención de
  cada versión. Reutiliza la verificación de antecedentes. **197/197** en
  cuatro suites sin conexión. Build, compilación del arnés, ESLint, Prettier
  y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#hallazgos-de-put-del-primer-traspaso-bloque-261).
- El bloque **260** parte de `4288214` en `codex/animal-transfer-planning`
  con árbol e índice limpios. La lectura del alcance posterior puede
  exportar las observaciones retenidas. El colector relee informes,
  bytes y retención por permiso histórico, staging y final, y combina los
  hallazgos con los PUT vigentes. **133/133** en cuatro suites sin conexión.
  Build, compilación del arnés, ESLint, Prettier y diff --check correctos.
  Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#hallazgos-de-put-de-antecedentes-retenidos-bloque-260).
- El bloque **259** parte de `e9a4534` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara el lector del archivo versionado
  para los seis protocolos de evidencia por permiso inicial y retenido.
  Coteja emisor, protocolo, alcance y hash con el contrato existente.
  **113/113** en tres suites sin conexión. Build, compilación del arnés,
  ESLint, formato y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#informes-independientes-de-versión-por-permiso-bloque-259).
- El bloque **258** parte de `e2e9d7d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El colector puede releer los permisos de los
  PUT vigentes, cotejar los eventos y las versiones, y combinar los
  hallazgos con el inventario y la evidencia restante de otra fuente.
  Mantiene la vigencia fijada y conserva el formato del archivo. **104/104**
  en tres suites sin conexión. Build, compilación del arnés, ESLint, formato
  y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#auditoría-de-put-vigentes-para-el-colector-bloque-258).
- El bloque **257** parte de `508f547` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El colector coteja ambos documentos y confirma
  los hallazgos antes de publicar el inventario. Ambas escrituras son
  condicionales y versionadas. Reutiliza la escritura del informe firmado.
  **210/210** en cuatro suites sin conexión. Build, compilación del arnés,
  ESLint, formato y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#archivo-del-inventario-y-los-hallazgos-del-colector-bloque-257).
- El bloque **256** parte de `8801ae2` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Coteja permisos y versiones de las copias
  retenidas y vigentes del período posterior contra el alcance original.
  El colector debe incluir un hallazgo por permiso seleccionado. Conserva
  el alcance y el sobre firmado. **176/176** en tres suites sin conexión
  tras ajustar los datos de prueba. Build, compilación del arnés, ESLint,
  formato y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#permisos-y-versiones-del-período-posterior-en-el-inventario-bloque-256).
- El bloque **255** parte de `7259cc2` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Exporta intentos de copia del snapshot inicial
  y exige incorporar cada permiso registrado al inventario y a los hallazgos
  del colector. Conserva el alcance y sobre firmado. **169/169** en tres
  suites sin conexión. Build, compilación del arnés, ESLint, formato y diff
  --check correctos. Sin cambios de HTTP o esquema. Sigue el enlace posterior.
  [Contrato](./animal-transfer-stable-s3-cut.md#permisos-de-copia-del-período-inicial-en-el-inventario-bloque-255).
- El bloque **254** parte de `b081198` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el comando separado que verifica el
  alcance, carga la clave Ed25519 montada con huella pública fija y publica
  con los adaptadores existentes. **94/94** en dos suites sin conexión.
  Build, compilación del arnés, ESLint, formato y diff --check correctos.
  La entrada compilada mostró ayuda y rechazó un archivo de alcance inválido
  sin conexión. Sin cambios de HTTP o esquema. Sigue el productor del colector.
  [Configuración](./animal-transfer-stable-s3-cut.md#entrada-operativa-y-clave-del-emisor-bloque-254).
- El bloque **253** parte de `4acb61b` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Publica el sobre firmado con creación
  condicional, checksum y recibo versionado. Ante colisión o respuesta
  incierta solo confirma el mismo sobre leído del archivo. **184/184** en
  cuatro suites sin conexión tras ajustar la comparación del JSON. Build,
  compilación del arnés, ESLint, formato y diff --check correctos. Sin cambios
  de HTTP o esquema. Siguiente paso, entrada operativa y custodia de clave.
  [Contrato](./animal-transfer-stable-s3-cut.md#publicación-versionada-de-cobertura-firmada-bloque-253).
- El bloque **252** parte de `8b36796` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El emisor puede leer el inventario y los
  hallazgos versionados del archivo del colector. Fija alcance y generación
  en las dos lecturas y el hash exacto del inventario en la segunda. Se
  conserva el sobre firmado para ambos períodos. **177/177** sin conexión
  en cuatro suites. Build, compilación del arnés, ESLint, formato y diff
  --check correctos. Sin cambios de HTTP o esquema. Siguiente paso,
  publicación versionada del informe.
  [Contrato](./animal-transfer-stable-s3-cut.md#lectura-del-archivo-operativo-de-evidencia-bloque-252).
- El bloque **251** parte de `eaa32c2` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El lector coteja el inventario completo de
  escritores y efectos de copia con un hallazgo por identidad bajo el mismo
  alcance, generación y vigencia. Un grupo vacío requiere constancia de
  completitud. Ambos lectores de cobertura conservan su formato firmado.
  **138/138** sin conexión en tres suites. Build, compilación del arnés,
  ESLint, formato y diff --check correctos. Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#cotejo-del-inventario-de-escritores-y-efectos-bloque-251).
- El bloque **250** parte de `df7eb7d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara el emisor de cobertura Ed25519 para
  ambos períodos en el formato existente. Solicita evidencia al proveedor
  independiente y valida alcance, generación, inventario, seis grupos de
  escritores, efectos y horizonte antes de firmar. **123/123** sin conexión
  en tres suites. Build, compilación del arnés, ESLint, formato y diff --check
  correctos. La fuente operativa y la publicación quedan pendientes.
  Sin cambios de HTTP o esquema.
  [Contrato](./animal-transfer-stable-s3-cut.md#emisión-independiente-de-cobertura-firmada-bloque-250).
- El bloque **249** validó en `0760fce` los siete casos focalizados con Mongo
  8.0.34 local. **7/7** en la primera corrida (15.840 s), incluidos los dos
  cierres consecutivos, ambos históricos, la concurrencia, la revocación y
  la reversión. Las siete bases se verificaron ausentes, el contenedor se
  retiró y el puerto quedó libre. Autorización utilizada y cerrada. El ensayo
  usó almacenamiento y cobertura sintéticos. Sin ajustes al código o al arnés.
  [Evidencia](./validation/transfer-consecutive-ownership-mongo-249.json).
- El bloque **248** parte de `db995ed` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Extiende el arnés para emitir ambos recibos
  en una base desechable y leer el histórico de cada dueño desde otro
  cliente. Siembra las copias reconciliadas, registra referencias y
  acreditaciones con los adaptadores y verifica cuatro versiones con
  almacenamiento simulado. **66/66** sin conexión en cinco suites,
  compilación, descubrimiento, ESLint, formato y diff --check correctos.
  El bloque 249 ejecutó la secuencia en Mongo local.
  [Alcance](./ownership-archive-history.md#dos-cierres-consecutivos-en-el-arnés-mongo-bloque-248).
- El bloque **247** parte de `ad6bdf2` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara un caso que ejecuta el primer cierre,
  inicia el segundo traspaso desde ese recibo e importa y sella sus
  antecedentes y la ficha vigente en la misma base. Coteja las dos versiones
  publicadas de la foto y la reserva del segundo ítem. Compilación del arnés,
  descubrimiento, ESLint, formato y diff --check correctos. Pendiente la
  ejecución en Mongo. Sin cambios de runtime o HTTP.
  [Alcance](./ownership-archive-history.md#preparación-del-segundo-expediente-desde-el-primer-cierre-bloque-247).
- El bloque **246** parte de `fbc05e7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El arnés del segundo traspaso usa el lector
  real del recibo predecesor, reconstruido desde la primera solicitud, su
  ítem, la acreditación y el archivo sembrados. El segundo período y su
  reserva siguen las identidades del primer recibo. Un recibo alterado
  bloquea el segundo cierre. **66/66** sin conexión en cinco suites.
  Compilación del arnés, descubrimiento, ESLint, formato y diff --check
  correctos. Pendiente la corrida Mongo. Sin cambios de runtime, HTTP o
  esquema.
  [Alcance](./ownership-archive-history.md#relectura-del-primer-recibo-en-el-segundo-cierre-bloque-246).
- El bloque **245** parte de `837dde4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El cierre del segundo período reconstruye la
  cobertura, la proyección retenida y su alcance desde los registros del
  arnés en la transacción del cierre. Una referencia alterada provoca
  rollback y el cierre se puede repetir con la referencia original. El
  arnés aporta el recibo del primer traspaso y simula los bytes. **65/65**
  sin conexión en cinco suites. Compilación del arnés, descubrimiento,
  ESLint, formato y diff --check correctos. Pendiente la corrida Mongo.
  Sin cambios de runtime, HTTP o esquema.
  [Alcance](./ownership-archive-history.md#reconstrucción-de-la-proyección-al-cerrar-bloque-245).
- El bloque **244** parte de `df7d476` en `codex/animal-transfer-planning`
  con árbol e índice limpios. La descarga del antecedente usa el adaptador
  real para reconstruir la cadena histórica, staging y final del archivo
  sembrado. El arnés comprueba que la falta de un permiso bloquee la lectura
  antes de abrir almacenamiento. Permanece el doble de proyección retenida
  durante el cierre y se simulan los bytes. **64/64** sin conexión en cinco
  suites. Tras añadir la comprobación BSON, **13/13** en la suite de
  descarga. Compilación, descubrimiento, ESLint, formato y diff --check
  correctos. Sin cambios de runtime o HTTP.
  [Alcance](./ownership-archive-history.md#reconstrucción-de-las-copias-del-antecedente-bloque-244).
- El bloque **243** parte de `537ab5a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara la descarga de la foto propia y el
  antecedente del segundo período desde el recibo persistido. El arnés
  usa generaciones de conservación de Mongo para el cierre y la descarga.
  La reconciliación del antecedente y los bytes de almacenamiento siguen
  simulados. **50/50** sin conexión en cuatro suites, compilación del arnés,
  descubrimiento, ESLint, formato y diff --check correctos. Pendiente la
  ejecución con Mongo. Sin cambios de runtime, HTTP o esquema.
  [Alcance](./ownership-archive-history.md#arnés-mongo-de-descarga-del-segundo-período-bloque-243).
- El bloque **242** parte de `7366672` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara dos casos Mongo que abren el histórico
  desde el recibo del cierre. El primero incluye descarga versionada con S3
  simulado y revocación de conservación desde otro cliente. El segundo
  pagina la ficha y el antecedente con un cursor ligado a la publicación.
  Compilación, descubrimiento, ESLint y formato correctos. Los dos casos
  están pendientes de ejecución en Mongo. Sin cambios de runtime o HTTP.
  [Alcance](./ownership-archive-history.md#arnés-mongo-de-lectura-tras-el-cierre-bloque-242).
- El bloque **241** parte de `c088263` en `codex/animal-transfer-planning`
  con las correcciones de siembra del bloque 240. El adaptador conserva el
  error original cuando una operación interna ya abortó la transacción.
  La siembra del segundo traspaso conserva intacta la proyección acreditada.
  **6/6** en la última repetición focalizada con Mongo 8.0.34 local
  (10.707 s). **171/171** sin conexión en cuatro suites, build, compilación
  del arnés, ESLint y formato correctos. Se verificaron las 18 bases de
  las tres repeticiones, se retiraron los contenedores y el puerto quedó
  libre. Autorización utilizada y cerrada.
  [Evidencia focalizada](./validation/transfer-ownership-cut-retest-mongo-241.json).
- El bloque **240** ejecutó los 443 casos originales en `c088263`. Pasaron
  los 437 de la suite principal. Los seis casos de cierre fallaron en la
  siembra y se validaron por separado en el bloque 241. Las 443 bases
  originales se verificaron como ausentes y la autorización quedó cerrada.
  [Evidencia original](./validation/transfer-ownership-cut-mongo-240.json).
- El bloque **239** parte de `ebe514f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade tres casos opt-in del primer traspaso
  con foto, evidencia firmada, invalidación desde otro cliente y reversión
  de la publicación. El arnés queda en 443 casos previstos y conserva
  las 22 colecciones permitidas. Compilación, descubrimiento de la suite,
  79/79 pruebas focalizadas sin conexión, ESLint y formato correctos.
  Ejecución real pendiente.
  [Alcance](./animal-transfer-stable-s3-cut.md#arnés-mongo-del-corte-inicial-con-foto-bloque-239).
- El bloque **238** parte de `db75dae` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prueba con dobles el primer traspaso de
  una foto capturada, desde los registros de las copias reconciliadas
  y la cobertura firmada hasta el cierre. Incluye bytes finales alterados
  y reversión transaccional por fallo tardío del outbox. 686/686 pruebas
  sin conexión en 17 suites, incluidas 3 nuevas. Compilación del arnés
  Mongo, ESLint, formato y diff --check correctos.
  [Alcance](./animal-transfer-stable-s3-cut.md#ensayo-del-corte-inicial-con-una-foto-bloque-238).
- El bloque **237** parte de `84fcc54` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Produce y registra evidencia del primer
  traspaso con cobertura firmada, verificación de las versiones histórica
  y final, y revalidación de la reserva y controles en otra transacción.
  170/170 pruebas sin conexión en 4 suites, incluidas 5 nuevas. Build,
  compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#producción-de-evidencia-para-el-corte-inicial-bloque-237).
- El bloque **236** parte de `24fd137` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Lee el informe firmado de cobertura del
  corte posterior desde un bucket versionado, fija emisor y generación
  de controles y exige todos los grupos de escritores y efectos de copia.
  66/66 pruebas sin conexión en 4 suites, incluidas 15 nuevas. Build,
  compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Quedan pendientes el emisor operativo y la prueba de infraestructura.
  [Contrato](./animal-transfer-stable-s3-cut.md#lectura-de-cobertura-firmada-para-el-corte-posterior-bloque-236).
- El bloque **235** parte de `a965fb8` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Verifica bytes y retención de las versiones
  retenidas y vigentes del corte posterior y combina la evidencia con un
  informe independiente de escritores. Registra el informe tras reconstruir
  el alcance y cercar los controles en una segunda transacción. 99/99
  pruebas sin conexión en 4 suites, incluidas 6 nuevas. Build, compilación
  del arnés Mongo, ESLint, formato y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#producción-de-evidencia-para-el-corte-posterior-bloque-235).
- El bloque **234** parte de `61cb42a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Implementa el colector de notificaciones con
  actualización condicional por destino. Conserva eventos concurrentes y
  deduplica entregas tras perder el acuse. 57/57 pruebas sin conexión en 4
  suites, incluidas 7 nuevas. Build, compilación del arnés Mongo, ESLint,
  formato y diff --check correctos. Pendiente el cableado Lambda/S3 e IAM.
  [Contrato](./ownership-archive-history.md#archivo-concurrente-de-notificaciones-s3-bloque-234).
- El bloque **233** parte de `6bddd56` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta el lector de auditoría a un archivo
  S3 privado y versionado. Valida el alcance de las notificaciones del
  destino exacto y admite entregas duplicadas o tardías. 50/50 pruebas sin
  conexión en 4 suites, incluidas 21 nuevas. Build, compilación del arnés
  Mongo, ESLint, formato y diff --check correctos. Quedan pendientes el
  colector autenticado y la verificación en infraestructura.
  [Contrato](./ownership-archive-history.md#lectura-del-archivo-independiente-de-notificaciones-bloque-233).
- El bloque **232** parte de `5c499ea` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Liga una marca firmada de cada PUT de medios
  vigentes a su permiso persistido. El lector coteja una notificación
  independiente y los metadatos de la versión exacta incluso cuando se
  pierde la respuesta. 115/115 pruebas sin conexión en 6 suites, incluidas
  9 nuevas. Build, compilación del arnés Mongo, ESLint, formato y
  diff --check correctos. Queda por conectar el origen autenticado y
  probarlo en el entorno autorizado.
  [Contrato](./ownership-archive-history.md#correlación-del-permiso-con-la-versión-notificada-bloque-232).
- El bloque **231** parte de `0e55120` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el adaptador S3 interno que firma el PUT
  sin red, fija el hash de la solicitud y transmite una vez tras un permiso
  confirmado. Verifica longitud y SHA-256 del cuerpo. El efecto permanece
  `UNKNOWN` hasta contar con evidencia independiente. 49/49 pruebas sin
  conexión en 3 suites, incluidas 13 nuevas. Build, compilación del arnés,
  ESLint, formato y diff --check correctos.
  [Contrato](./ownership-archive-preparation.md#transporte-s3-de-un-solo-envío-bloque-231).
- El bloque **230** parte de `d996be7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Exige eventos de auditoría distintos para los
  PUT histórico y final y coteja destino y digest con ambos permisos antes
  de leer bytes. 29/29 pruebas sin conexión en 3 suites, incluidas 7 nuevas.
  Build, compilación del arnés, ESLint, formato y diff --check correctos.
  [Contrato](./ownership-archive-history.md#cotejo-de-auditoría-y-permisos-de-las-copias-vigentes-bloque-230).
- El bloque **229** parte de `86766e6` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta el cierre del período inicial y la
  relectura exacta de su comprobante con el mecanismo de confirmación del
  segundo traspaso. El expediente sin archivos se publica tras ejecutar el
  escritor en el doble transaccional. 159/159 pruebas sin conexión en 4
  suites, incluidas 4 nuevas. Build, compilación del arnés, ESLint, formato
  y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#confirmación-del-cierre-del-período-inicial-bloque-229).
- El bloque **228** parte de `f8dabdf` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta el cierre posterior a una transacción
  Mongo acotada por la vigencia del corte y agrega la relectura independiente
  del comprobante cuando el cierre queda sin confirmación. El arnés de 440
  casos usa esta entrada de cierre. 88/88 pruebas sin conexión en 3 suites,
  incluidas 3 nuevas. Build, compilación del arnés, ESLint, formato y diff
  --check correctos. [Contrato](./ownership-archive-history.md#confirmación-mongo-del-cierre-por-ítem-bloque-228).
- El bloque **227** parte de `33d5607` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara tres casos opt-in de cierre en Mongo:
  rotación con índice activo, dos ítems concurrentes y reversión al fallar
  la publicación. El arnés queda con 440 casos previstos y 22 colecciones.
  Compilación, descubrimiento y 85/85 pruebas sin conexión en 3 suites.
  ESLint, formato y diff --check correctos. Ensayo real pendiente.
  [Alcance](./ownership-archive-history.md#arnés-mongo-del-cierre-del-segundo-traspaso-bloque-227).
- El bloque **226** parte de `22ff555` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Valida con dobles el cierre del segundo
  traspaso, la publicación del expediente, la reversión completa ante
  un fallo tardío y la relectura del comprobante tras perder la respuesta.
  5 casos nuevos, 165/165 en 5 suites focalizadas. Build, compilación del
  arnés Mongo, ESLint, formato y diff --check correctos.
  [Alcance](./ownership-archive-history.md#validación-transaccional-del-cierre-del-segundo-traspaso-bloque-226).
- El bloque **225** parte de `c50b14e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Valida con dobles la descarga de una foto del
  segundo período con la versión del corte conjunto, ambos permisos de copia
  y la conservación original o renovada. 6 casos nuevos, 120/120 en 4 suites
  focalizadas. Build, compilación del arnés Mongo, ESLint, formato y diff
  --check correctos. [Alcance](./ownership-archive-history.md#descarga-de-archivos-propios-del-segundo-período-bloque-225).
- El bloque **224** parte de `59e4b84` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Valida con dobles la apertura del expediente
  del segundo traspaso y la descarga del antecedente antes y después de
  renovar su conservación. 7 casos nuevos, 180/180 en 6 suites focalizadas.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  [Alcance](./ownership-archive-history.md#validación-de-la-descarga-del-segundo-período-bloque-224).
- El bloque **223** parte de `70b3a4e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta la lista interna de períodos cerrados
  propios con la apertura del expediente por su publicación verificada.
  67/67 pruebas focalizadas con dobles, incluido el recorrido lista–expediente.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  [Contrato](./ownership-archive-history.md#consulta-de-períodos-históricos-por-dueño-bloque-223).
- El bloque **222** parte de `176e918` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Verifica retención y bytes de la versión histórica
  exacta y registra la renovación con el horizonte pedido bajo controles activos.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#verificación-de-la-conservación-renovada-bloque-222).
- El bloque **221** parte de `3043f46` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Extiende el registro y la relectura de
  conservación a las versiones históricas del segundo período publicado.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#renovación-de-la-conservación-del-segundo-período-bloque-221).
- El bloque **220** parte de `1dffb60` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta el comprobante del segundo traspaso
  con la lectura y descarga internas del expediente del período cerrado.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#lectura-y-descarga-del-segundo-período-publicado-bloque-220).
- El bloque **219** parte de `8dfd8d5` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Reconstruye los permisos y compone auditoría
  de versión, retención y verificación de bytes para reconciliar el envío incierto.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#evidencia-de-copias-vigentes-con-respuesta-incierta-bloque-219).
- El bloque **218** parte de `eafd87f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Liga las dos copias de cada archivo vigente al
  expediente sellado, con custodia, permiso único y cotejo de permisos al reconciliar.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check correctos.
  Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#envío-interno-de-copias-vigentes-posteriores-bloque-218).
- El bloque **217** parte de `7f15f55` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Reconcilia y registra la evidencia de las
  versiones vigentes copiadas y la conecta con el corte conjunto posterior.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#acreditación-de-archivos-vigentes-posteriores-bloque-217).
- El bloque **216** parte de `9277a16` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara por ítem el expediente vigente y los
  antecedentes publicados, y sella ambos bajo la reserva original.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas de ejecución diferidas.
  [Contrato](./ownership-archive-history.md#preparación-del-expediente-posterior-bloque-216).
- El bloque **215** parte de `a0e862e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra el inicio interno posterior y fija
  el predecesor publicado y la reserva original en la misma transacción.
  Conserva el inicio inicial y la aceptación pública deshabilitada.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#inicio-interno-con-antecedentes-publicados-bloque-215).
- El bloque **214** parte de `4508784` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Conecta el cierre interno de propiedad para
  una decisión posterior ya registrada y la relectura de su comprobante.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#cierre-interno-de-propiedad-posterior-bloque-214).
- El bloque **213** parte de `1af7f5f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Consume el informe conjunto en la misma
  transacción que los antecedentes y las referencias de recursos vigentes.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#consumo-del-informe-conjunto-bloque-213).
- El bloque **212** parte de `34ade22` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Coteja, registra y relee la acreditación
  independiente del alcance conjunto de un período posterior.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#acreditación-del-expediente-conjunto-bloque-212).
- El bloque **211** parte de `f86930e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Liga la proyección de archivos vigentes y
  sus versiones acreditadas con el alcance de corte de antecedentes.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#alcance-conjunto-de-recursos-vigentes-y-antecedentes-bloque-211).
- El bloque **210** parte de `4513606` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el cotejo interno de una decisión ya
  registrada, su reserva y el expediente completo de un período posterior.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#cotejo-del-expediente-completo-en-un-período-posterior-bloque-210).
- El bloque **209** parte de `1c00b3e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Extrae la escritura compartida de períodos y
  control y añade la relectura exacta del vínculo de publicación de antecedentes.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#relectura-del-vínculo-de-publicación-y-escritura-de-períodos-bloque-209).
- El bloque **208** parte de `9c53bbc` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone el recibo de antecedentes con el
  escritor de propiedad y liga su publicación en la misma transacción.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#vínculo-del-recibo-de-antecedentes-con-la-publicación-bloque-208).
- El bloque **207** parte de `aa58d0d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Guarda los vínculos de antecedentes y su
  recibo en la misma transacción que consume la acreditación.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#guardado-de-referencias-y-recibo-de-antecedentes-bloque-207).
- El bloque **206** parte de `4824cff` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara el consumo único de la acreditación
  de antecedentes junto con las escrituras del llamador.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#consumo-transaccional-de-la-acreditación-de-antecedentes-bloque-206).
- El bloque **205** parte de `10a937c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra la acreditación de antecedentes por
  alcance e informe y reconstruye su fila bajo los fences originales.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#registro-durable-de-la-acreditación-de-antecedentes-bloque-205).
- El bloque **204** parte de `4f543f5` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Coteja la acreditación independiente del corte
  de antecedentes y cerca sus controles en la transacción del llamador.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#cotejo-de-la-acreditación-del-corte-de-antecedentes-bloque-204).
- El bloque **203** parte de `da2bff4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Fija el alcance local de corte de antecedentes
  con la proyección, los permisos y las versiones histórica y final.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#alcance-local-del-corte-de-antecedentes-bloque-203).
- El bloque **202** parte de `c094cf5` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Reconstruye la proyección de antecedentes
  seleccionada y cerca la reserva y la conservación en la sesión del llamador.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#revalidación-transaccional-de-la-proyección-de-antecedentes-bloque-202).
- El bloque **201** parte de `fc44977` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Construye la proyección interna de antecedentes
  de solo lectura, ligada a la cobertura preparada y a la reserva original.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#proyección-interna-de-antecedentes-bloque-201).
- El bloque **200** parte de `b5226df` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Coteja referencias finales `PREPARED` y
  vínculos de entradas retenidas contra el manifiesto publicado.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#cobertura-de-referencias-y-entradas-retenidas-bloque-200).
- El bloque **199** parte de `0e750aa` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Persiste por archivo una referencia final
  `PREPARED` de antecedentes tras revalidar la evidencia en la misma transacción.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#registro-de-referencias-finales-de-antecedentes-bloque-199).
- El bloque **198** parte de `e134ec9` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Observa la cobertura paginada de versiones
  finales de antecedentes contra el manifiesto del predecesor publicado.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#cobertura-de-versiones-finales-de-antecedentes-bloque-198).
- El bloque **197** parte de `f12c1cb` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone el envío único del PUT final de
  antecedentes y registra su versión exacta con evidencia independiente.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#envío-y-reconciliación-del-put-final-de-antecedentes-bloque-197).
- El bloque **196** parte de `eab18fb` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Sella la versión exacta de staging y liga
  el lector abierto y el transporte al permiso único del PUT final.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#custodia-y-permiso-único-del-put-final-de-antecedentes-bloque-196).
- El bloque **195** parte de `20c2972` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara el destino generacional desde staging
  reconciliado y declara un único PUT final protegido bajo la reserva original.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#intención-y-declaración-del-put-final-de-antecedentes-bloque-195).
- El bloque **194** parte de `56b0fb8` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone el envío único de staging y registra
  la versión exacta reconciliada con evidencia de procedencia y conservación.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#envío-y-reconciliación-de-staging-de-antecedentes-bloque-194).
- El bloque **193** parte de `3508cdc` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Sella los bytes de staging de antecedentes y
  liga el lector abierto al registro único de `MAY_RUN`.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#custodia-y-permiso-único-de-staging-de-antecedentes-bloque-193).
- El bloque **192** parte de `6d906a4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Declara el primer PUT de staging de
  antecedentes con conservación y protección de destino acreditadas.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#declaración-del-put-de-staging-de-antecedentes-bloque-192).
- El bloque **191** parte de `be32823` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Fija staging de antecedentes a la revisión
  histórica reconciliada y revalida su conservación bajo la reserva.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#preparación-de-staging-desde-el-histórico-reconciliado-bloque-191).
- El bloque **190** parte de `676cc22` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Reconcilia la revisión histórica por permiso,
  informe independiente y bytes exactos. Registra la conservación bajo CAS.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#reconciliación-de-la-versión-histórica-escrita-bloque-190).
- El bloque **189** parte de `953cd9a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone la delegación única del PUT histórico
  bajo permiso nuevo reconocido y registra el retorno local como `UNKNOWN`.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#delegación-única-y-retorno-local-del-put-histórico-bloque-189).
- El bloque **188** parte de `d4a1149` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra una sola marca `MAY_RUN` por
  intento publicado, ligada al lector abierto y al transporte preparado.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#permiso-único-del-intento-histórico-versionado-bloque-188).
- El bloque **187** parte de `d2e5abf` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Custodia los bytes del intento publicado y
  liga el sello a su versión original y a la protección de destino.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#custodia-del-intento-histórico-versionado-bloque-187).
- El bloque **186** parte de `fa4c7e1` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Declara el primer intento de copia de un
  antecedente con protección de destino y conservación vigentes.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#declaración-del-intento-histórico-versionado-bloque-186).
- El bloque **185** parte de `8218b37` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra la intención de copia de antecedentes
  con la versión exacta y la conservación revalidada bajo la reserva destino.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#admisión-local-de-copia-versionada-bloque-185).
- El bloque **184** parte de `915306d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara antecedentes paginados con versiones
  históricas acreditadas y coteja el manifiesto al completar.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#preparación-paginada-desde-el-predecesor-publicado-bloque-184).
- El bloque **183** parte de `386d856` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Fija el recibo del predecesor publicado en
  la preparación manual y coteja la apertura del período destino.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#vínculo-del-predecesor-publicado-bloque-183).
- El bloque **182** parte de `44c3bc6` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra y aplica una renovación de conservación
  ligada a la versión publicada, al recibo y a controles activos.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#renovación-de-conservación-por-versión-publicada-bloque-182).
- El bloque **181** parte de `558d5c7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone la descarga privada versionada
  por el backend con horizonte, cancelación y verificación de tamaño
  y SHA-256. Permanece fuera de HTTP.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#descarga-privada-de-una-versión-histórica-bloque-181).
- El bloque **180** parte de `0104598` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade la lectura interna paginada para el
  dueño del período cerrado y la resolución privada de la versión
  histórica bajo la publicación y conservación verificadas.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-history.md#lectura-interna-del-período-publicado-bloque-180).
- El bloque **179** parte de `1cc71ef` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone el cierre interno por ítem con
  propietario, referencias, períodos, reserva, publicación, recibo,
  estado, auditoría y avisos/outbox en la sesión del consumo. Permite
  releer el resultado exacto. Sigue fuera del grafo HTTP.
  Build, compilación del arnés Mongo, ESLint, formato y diff --check
  correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#commit-interno-de-propiedad-por-ítem-bloque-179).
- El bloque **178** parte de `6d56667` en `codex/animal-transfer-planning`
  con árbol e índice limpios. El consumo coteja el expediente vivo en
  la misma sesión y entrega cambios acotados de dueño y referencias.
  Build, compilación del arnés de escrituras Mongo, ESLint, formato y
  diff --check correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#cotejo-del-expediente-vivo-antes-de-escribir-bloque-178).
- El bloque **177** parte de `3ac346a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Implementa el marcador único de consumo
  por ítem y la llamada a las escrituras del llamador en la misma
  transacción, bajo la reserva y generaciones activas.
  Build, compilación de arneses, ESLint, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#consumo-único-en-la-transacción-del-ítem-bloque-177).
- El bloque **176** parte de `8c456b4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra y relee la acreditación
  independiente por alcance y hash del reporte. El registro cerca
  la reserva y las generaciones de acreditación y conservación.
  Build, compilación de arneses, ESLint, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#registro-y-relectura-de-la-acreditación-por-alcance-bloque-176).
- El bloque **175** parte de `6a907d9` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Fija el alcance de corte sobre la selección,
  el inventario local de la puerta y la conservación histórica y final.
  Define el cotejo del reporte independiente y conserva `NOT_AUTHORIZED`.
  Build, ESLint, formato y diff --check correctos. Pruebas diferidas
  por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#alcance-del-corte-para-la-proyección-seleccionada-bloque-175).
- El bloque **174** parte de `bcf0953` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Liga el candidato a una selección y relee
  el sello, manifiesto, cobertura y proyección en la misma sesión del
  llamador. Conserva `NOT_AUTHORIZED`. Build, ESLint, formato y
  diff --check correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-projection-read.md#selección-y-relectura-transaccional-por-ítem-bloque-174).
- El bloque **173** parte de `513fd78` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Construye en memoria la proyección del
  destinatario desde el digest de entradas y los registros `PREPARED`
  cotejados. El candidato conserva `NOT_AUTHORIZED`.
  Build, ESLint, formato y diff --check correctos. Pruebas diferidas
  por solicitud del usuario.
  [Contrato](./ownership-archive-recipient-projection.md#proyección-desde-el-manifiesto-sellado-por-ítem-bloque-173).
- El bloque **172** parte de `7d59f7c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Comprueba la cobertura conjunta de
  versiones finales y registros `PREPARED` bajo el manifiesto sellado.
  Coteja cada constancia y cuenta todos los registros del expediente
  en la página de cierre. Build, ESLint, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-media-registration.md#cobertura-de-registros-preparados-bloque-172).
- El bloque **171** parte de `3e11a86` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra medios `PREPARED` por archivo
  a partir de la versión final reconciliada. La transacción revalida
  el manifiesto, la reserva original y la conservación.
  Build, compilación de arneses, ESLint, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-media-registration.md#registro-por-ítem-desde-la-versión-final-bloque-171).
- El bloque **170** parte de `3fcdfe3` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Observa la cobertura de versiones finales
  reconciliadas bajo el sello original y compara conteo y digest con
  el manifiesto persistido. La observación es interna y de solo lectura.
  Build, ESLint, formato y diff --check correctos. Pruebas diferidas
  por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#cobertura-de-versiones-finales-por-ítem-bloque-170).
- El bloque **169** parte de `5dca033` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Completa el flujo interno del PUT final
  por archivo: custodia, permiso inicial, delegación única, retorno
  local y reconciliación de la versión exacta con conservación acreditada.
  Build, formato y diff --check correctos. Pruebas diferidas por
  solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#custodia-permiso-y-reconciliación-del-put-final-bloque-169).
- El bloque **168** parte de `2012dae` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define y registra el PUT final `INTENDED`
  desde la versión reconciliada de staging. La declaración conserva el
  destino generacional y exige su propia acreditación, la puerta abierta
  y las generaciones vigentes. Build, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#declaración-del-put-final-generacional-bloque-168).
- El bloque **167** parte de `90a265d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Guarda la intención final generacional por
  archivo desde la versión reconciliada de staging. La reserva y la
  conservación se revalidan en la misma transacción, también al repetir.
  Build, formato y diff --check correctos. Pruebas diferidas por
  solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#intención-final-desde-la-versión-de-staging-bloque-167).
- El bloque **166** parte de `4127958` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Reconcilia y registra la versión exacta
  de staging bajo su permiso y la generación de conservación. Build,
  formato y diff --check correctos. Pruebas diferidas por solicitud
  del usuario.
  [Contrato](./ownership-archive-preparation.md#reconciliación-de-la-versión-exacta-de-staging-bloque-166).
- El bloque **165** parte de `ddd2006` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Guarda el resultado local del PUT de
  staging bajo el permiso exacto y permite releerlo tras revocación.
  Build, formato y diff --check correctos. Pruebas diferidas por
  solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#evidencia-local-posterior-al-put-de-staging-bloque-165).
- El bloque **164** parte de `cb3ff70` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone el dispatcher de staging con
  custodia y preparación compartida de transporte. Delega una vez tras
  confirmar el permiso y devuelve `UNKNOWN`. Build, formato y
  diff --check correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#delegación-única-del-put-de-staging-bloque-164).
- El bloque **163** parte de `1b88928` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra el permiso PUT de staging y
  permite consultarlo por ID de autorización tras revocar la puerta.
  Build, formato y diff --check correctos. Pruebas diferidas por
  solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#registro-del-primer-permiso-put-de-staging-bloque-163).
- El bloque **162** parte de `ac7512f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define la marca `MAY_RUN` de staging
  ligada al artefacto, al request y a la conservación y protección
  originales. Build, formato y diff --check correctos. Pruebas
  diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#contrato-del-primer-permiso-put-de-staging-bloque-162).
- El bloque **161** parte de `d18ca3f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Lee y sella los bytes de la versión
  histórica exacta para staging y abre la generación bajo la
  declaración original. Build, formato y diff --check correctos.
  Pruebas diferidas por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#lectura-y-custodia-de-los-bytes-de-staging-bloque-161).
- El bloque **160** parte de `25c3dbc` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra y relee el PUT de staging
  `INTENDED` con su acreditación y protección bajo la puerta y reserva
  originales. Build, formato y diff --check correctos. Pruebas diferidas
  por solicitud del usuario.
  [Contrato](./ownership-archive-preparation.md#declaración-persistida-del-put-de-staging-bloque-160).
- El bloque **159** parte de `ab98fe0` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define el intento PUT de staging con GET
  histórico versionado y protección específica del destino. Pasaron
  **7 casos nuevos y 3 suites/432 pruebas sin conexión (23.990 s)**.
  Build, compilación del arnés, ESLint, formato y diff --check correctos.
  Conserva `NOT_AUTHORIZED`.
  [Contrato](./ownership-archive-preparation.md#definición-del-intento-put-de-staging-bloque-159).
- El bloque **158** parte de `9c877bc` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Enlaza la versión histórica V2 con la
  intención lógica de staging bajo la reserva y la conservación
  vigentes. Pasaron **8 casos nuevos y 6 suites/549 pruebas sin conexión
  (24.876 s)**. Build, compilación del arnés, ESLint, formato y
  diff --check correctos. La declaración física requiere un contrato propio.
  [Contrato](./ownership-archive-preparation.md#preparación-de-staging-desde-la-versión-histórica-v2-bloque-158).
- El bloque **157** parte de `16ab654` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Guarda y relee la observación de versión
  bajo el permiso exacto y cerca la generación de conservación en el
  primer registro. La relectura es histórica. Pasaron **6 casos nuevos
  y 5 suites/489 pruebas sin conexión (24.519 s)**. Build, compilación
  del arnés, ESLint, formato y diff --check correctos.
  [Contrato](./ownership-archive-preparation.md#registro-de-la-versión-observada-del-put-histórico-v2-bloque-157).
- El bloque **156** parte de `32a6ebb` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Observa la versión histórica explícita bajo
  el permiso exacto, con evidencia de procedencia y conservación para el
  horizonte solicitado. Pasaron **10 casos nuevos y 4 suites/439 pruebas
  sin conexión (23.038 s)**. Build, compilación del arnés, ESLint,
  formato y diff --check correctos. El registro y el consumo siguen pendientes.
  [Contrato](./ownership-archive-preparation.md#observación-de-la-versión-exacta-del-put-histórico-v2-bloque-156).
- El bloque **155** parte de `224d43f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra una observación `UNKNOWN` del
  retorno o error local bajo el permiso PUT V2 y permite consultarla
  tras revocación. Pasaron **5 casos nuevos y 4 suites/427 pruebas sin
  conexión (22.197 s)**. Build, compilación del arnés, ESLint, formato
  y diff --check correctos.
  [Contrato](./ownership-archive-preparation.md#evidencia-local-posterior-al-put-histórico-v2-bloque-155).
- El bloque **154** parte de `bbb23b9` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Compone custodia, acreditación y transporte
  explícito para una sola delegación tras confirmar el registro V2.
  Un resultado local conserva `UNKNOWN`. Pasaron **5 casos nuevos y
  3 suites/388 pruebas sin conexión (26.504 s)**. Build, compilación
  del arnés, ESLint, formato y diff --check correctos. El adaptador real
  sigue pendiente.
  [Contrato](./ownership-archive-preparation.md#delegación-única-del-put-histórico-v2-bloque-154).
- El bloque **153** parte de `13f061c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Persiste `MAY_RUN` del primer PUT V2 y
  permite consultarlo por ID de autorización tras revocar la puerta.
  Pasaron **9 casos nuevos y 4 suites/417 pruebas sin conexión
  (20.842 s)**. Build, compilación del arnés, ESLint, formato y
  diff --check correctos. El transporte permanece sin integrar.
  [Contrato](./ownership-archive-preparation.md#registro-interno-del-primer-permiso-histórico-put-v2-bloque-153).
- El bloque **152** parte de `d208610` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define la marca `MAY_RUN` del primer
  permiso histórico PUT V2 y su cotejo observacional tras revocación.
  Pasaron **10 casos nuevos y 2 suites/330 pruebas sin conexión
  (16.363 s)**. Build, ESLint, formato y diff --check correctos.
  La persistencia y la capacidad de delegar siguen pendientes.
  [Contrato](./ownership-archive-preparation.md#contrato-del-primer-permiso-histórico-put-v2-bloque-152).
- El bloque **151** parte de `041dac8` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Evalúa la admisión del destino en modo
  observacional. Coteja la acreditación con la protección registrada,
  relee los controles y aplica la ventana exacta. Pasaron **8 casos nuevos
  y 3 suites/364 pruebas sin conexión (16.715 s)**. Build, ESLint,
  formato y diff --check correctos.
  [Contrato](./animal-transfer-stable-s3-cut.md#evaluación-de-admisión-del-destino-histórico-bloque-151).
- El bloque **150** parte de `3a115e3` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Retoma las pruebas de los bloques 146–149.
  **24 casos nuevos y 9 suites/681 pruebas sin conexión (27.242 s)**.
  Corrige el primer registro de protección para que llegue a la escritura
  transaccional y conserva el conflicto de replay V2. Build, ESLint,
  formato y diff --check correctos. El arnés Mongo de **437 casos**
  compila y sigue pendiente de autorización específica.
  [Alcance](./animal-transfer-stable-s3-cut.md#validación-local-de-la-protección-del-destino-bloque-150).
- El bloque **149** parte de `74f0cce` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define el reporte de acreditación del
  destino exacto y el caso de uso que lo obtiene por un puerto de
  confianza, coteja y registra su hash bajo las guardas originales.
  Build, formato y diff --check correctos. Pruebas diferidas por
  solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#contrato-del-productor-de-protección-del-destino-bloque-149).
- El bloque **148** parte de `409f553` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra y relee la protección del destino
  en el intento V2 original. El primer registro compite con la revocación
  de la puerta y la invalidación de las generaciones de controles. La
  relectura y la repetición exacta son observacionales. Build, formato y
  diff --check correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#registro-interno-de-la-protección-del-destino-bloque-148).
- El bloque **147** parte de `6ce680e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define la evidencia de protección del destino
  para el intento y request V2 exactos, con referencias de creación,
  borrado y recreación, cobertura y continuidad. Build, formato y
  diff --check correctos. Pruebas diferidas por solicitud del usuario.
  [Contrato](./animal-transfer-stable-s3-cut.md#evidencia-de-protección-del-destino-histórico-v2-bloque-147).
- El bloque **146** parte de `b2aed7f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Relee el PUT V2 y su evidencia persistida
  bajo la puerta, reserva y perfil originales, sin escrituras ni apertura
  de custodia. Build y diff --check correctos. Por solicitud del usuario,
  se difieren las pruebas del lector y el ensayo Mongo de **437 casos**.
  [Contrato](./ownership-archive-preparation.md#relectura-interna-del-put-v2-bloque-146).
- El bloque **145** parte de `a71437e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **14 casos nuevos, 437 totales** para
  comprobar con dos clientes la fila V2, competencia entre protocolos,
  rollback y replay de evidencia. Pasaron **3 suites/171 pruebas sin
  conexión (14.337 s)**, compilación del arnés, ESLint, formato y diff --check.
  [Alcance](./ownership-archive-preparation.md#arnés-de-declaración-y-evidencia-del-put-v2-bloque-145).
- El bloque **144** parte de `c03e741` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Declara el PUT V2 y registra su evidencia
  en la misma fila bajo la puerta original. Mantiene la exclusión por
  intención y ordinal y el replay V1. Pasaron **14 casos nuevos y 4
  suites/398 pruebas focalizadas (26.774 s)** sin conexión, más build,
  compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#declaración-y-evidencia-del-put-v2-bloque-144).
- El bloque **143** parte de `9a810be` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define el PUT V2 con hash de evidencia,
  encabezados de representación y `Cache-Control: private, no-store` para
  el histórico. El replay V1 conserva su contrato. Pasaron **14 casos
  nuevos y 4 suites/383 pruebas focalizadas (20.651 s)** sin conexión, más
  build, compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#proyección-del-request-histórico-con-metadatos-bloque-143).
- El bloque **142** parte de `4e8cf28` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Captura metadatos de representación del GET
  versionado y los liga al sello como evidencia separada. Los hashes de
  sello e intento V1 conservan su contrato. Pasaron **9 casos nuevos y
  4 suites/346 pruebas focalizadas (20.895 s)** sin conexión, más build,
  compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#metadatos-de-representación-del-artefacto-histórico-bloque-142).
- El bloque **141** partió de `7fd0c1c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **423/423 casos en primera pasada
  (260.855 s)**, incluidos los 13 de declaración PUT, en Mongo 8.0.34
  local de un miembro con dos clientes por caso. Se cotejaron los 423
  namespaces creados con sus verificaciones de ausencia. El contenedor
  se retiró y el puerto 27018 quedó libre a las **18:43:17 -05:00 del
  2026-11-08**. Evidencia y documentación. **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-historical-put-declaration-mongo-141.json).
- El bloque **140** parte de `d23da89` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **13 casos nuevos, 423 totales** para
  comprobar con dos clientes la declaración PUT, sus conflictos y rollback,
  y el replay de metadatos tras pérdida de custodia. Pasaron **3 suites/171
  pruebas sin conexión (18.507 s)**, compilación del arnés, ESLint, formato y
  diff --check. El bloque 141 ejecutó el ensayo Mongo.
  [Alcance](./ownership-archive-preparation.md#arnés-de-declaración-del-put-histórico-bloque-140).
- El bloque **139** parte de `65bd7c5` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Declara el PUT como `INTENDED` en la puerta
  original, con fences de reserva y perfil. Comparte la posición inicial
  con la copia directa y admite replay de metadatos ante pérdida de custodia.
  Pasaron **10 casos nuevos y 4 suites/362 pruebas focalizadas (24.250 s)**
  sin conexión, más build, compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#declaración-del-put-bajo-la-puerta-original-bloque-139).
- El bloque **138** parte de `fae69ac` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define y coteja el primer `PUT_OBJECT`
  histórico bajo el anclaje y la reserva originales. Fija generación,
  hash del artefacto y condiciones del request. Pasaron **22 casos nuevos
  y 4 suites/268 pruebas focalizadas (24.753 s)** sin conexión, más build,
  compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#definición-del-intento-histórico-desde-artefacto-bloque-138).
- El bloque **137** parte de `88878ba` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Implementa custodia en memoria con cuotas por
  instancia, generaciones selladas y liberación explícita sin lectores.
  La pérdida de instancia hace inaccesible la generación. Pasaron **16
  casos nuevos y 4 suites/287 pruebas focalizadas (24.414 s)** sin conexión,
  más build, compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#custodia-acotada-en-memoria-bloque-137).
- El bloque **136** parte de `6d1c91f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Implementa sellado y apertura observacional
  con custodia explícita, verificación de bytes y relectura de las guardas
  originales. Conserva la generación si se pierde la respuesta de sellado.
  Pasaron **15 casos nuevos y 4 suites/305 pruebas focalizadas (26.776 s)**
  sin conexión, más build, compilación del arnés, ESLint, formato y
  diff --check. Adaptador de custodia y permisos pendientes.
  [Contrato](./ownership-archive-preparation.md#sellado-y-apertura-interna-del-artefacto-bloque-136).
- El bloque **135** parte de `6061152` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Comprueba con el SDK sin conexión un PUT
  sintético a partir de bytes aislados tras cerrar el GET versionado, y el
  rechazo previo a escritura ante digest distinto o cuerpo truncado. Pasaron
  **3 casos nuevos y 3 suites/256 pruebas focalizadas (27.010 s)**, ESLint,
  formato y diff --check. Ensayo y diseño, sin adaptación de runtime.
  [Contrato](./ownership-archive-preparation.md#lectura-y-escritura-con-bytes-aislados-bloque-135).
- El bloque **134** parte de `2dcf889` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define la evidencia exigida al productor de
  la cota y documenta que `CopyObject` directo queda bloqueado sin una
  garantía aplicable de última lectura. Añade un caso sin sockets con el SDK
  instalado, plazo local y respuesta HTTP 200 tardía. Pasaron **3 suites/127
  pruebas focalizadas (9.479 s)**, ESLint, formato y diff --check. Contrato y
  pruebas, sin implementación del productor.
  [Contrato](./ownership-archive-preparation.md#contrato-del-productor-de-la-cota-del-transporte-bloque-134).
- El bloque **133** partió de `31618c6` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **410/410 casos en primera pasada
  (317.237 s)**, incluidos los 14 de evaluación de la cota registrada, en
  Mongo 8.0.34 local de un miembro con dos clientes por caso. Se verificó
  la ausencia de los 410 namespaces, se retiró el contenedor y el puerto
  27018 quedó libre a las **16:57:38 -05:00 del 2026-11-08**. El bloque
  registró evidencia y documentación. **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-recorded-source-window-mongo-133.json).
- El bloque **132** parte de `6da955d` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **14 casos nuevos, 410 totales** para
  evaluar la cota persistida con dos clientes, comprobar el límite exclusivo
  y distinguir un snapshot anterior de una consulta nueva. Pasaron **3
  suites/243 pruebas sin conexión (28.282 s)**, compilación del arnés,
  ESLint, formato y diff --check. El bloque 133 ejecutó el ensayo Mongo.
  [Alcance](./ownership-archive-preparation.md#arnés-de-evaluación-de-la-cota-registrada-bloque-132).
- El bloque **131** parte de `1cd0ed2` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Evalúa la cota registrada junto al intento
  y la acreditación en el mismo snapshot. Exige hash exacto, firmante
  acreditado y límite exclusivo de delegación. Pasaron **9 casos nuevos**
  y **5 suites/348 pruebas focalizadas (27.231 s)** sin conexión, más build,
  compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#evaluación-con-la-cota-registrada-bloque-131).
- El bloque **130** partió de `dac2c3a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **396/396 casos en primera pasada
  (230.403 s)** en Mongo 8.0.34 local, un miembro y dos clientes por caso,
  incluidos los 16 de la cota. Se verificó la ausencia de los 396
  namespaces, se retiró el contenedor y el puerto 27018 quedó libre a las
  **16:10:31 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-delegation-bound-mongo-130.json).
- El bloque **129** parte de `0e029c7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **16 casos nuevos, 396 totales**.
  Cubren registro, rollback, carreras con revocación y reserva, y relectura
  tras perder la respuesta de un commit. Pasaron **3 suites/164 pruebas
  sin conexión (15.464 s)**, compilación del arnés, ESLint, formato y
  diff --check. Sin cambios de runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-registro-de-la-cota-de-delegación-bloque-129).
- El bloque **128** parte de `78d5441` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Registra la primera cota en `ATTEMPT` con
  CAS de ausencia, avance de puerta y cuatro fences de reserva en una
  transacción. Relectura y replay exacto sin escrituras. Pasaron **14
  casos nuevos** y **5 suites/363 pruebas focalizadas (32.648 s)** sin
  conexión, más build, compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#registro-de-la-primera-cota-de-delegación-bloque-128).
- El bloque **127** parte de `2af9302` y conserva los cambios locales
  del 126. Añade el modelo puro de cota por intento histórico inicial,
  con límite exclusivo de delegación y hash estable. Pasaron **14 casos
  nuevos** y **3 suites/206 pruebas focalizadas (23.340 s)** sin conexión,
  más build, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#identidad-de-la-cota-de-delegación-histórica-bloque-127).
- El bloque **126** parte de `2af9302` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define los pins, las escrituras concurrentes
  y la revalidación temporal para consumir evidencia de origen en un futuro
  permiso. Bloque de contrato, sin cambios de runtime. Pasaron **4 suites/
  245 pruebas focalizadas (12.959 s)** sin conexión y diff --check.
  [Contrato](./ownership-archive-preparation.md#consumo-transaccional-de-evidencia-de-origen-bloque-126).
- El bloque **125** partió de `51472fa` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **380/380 casos en primera pasada
  (262.874 s)** en Mongo 8.0.34 local, un miembro y dos clientes por caso,
  incluidos los 15 de evaluación. Se verificó la ausencia de los 380
  namespaces, se retiró el contenedor y el puerto 27018 quedó libre a las
  **13:31:22 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-read-window-mongo-125.json).
- El bloque **124** parte de `201b772` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **15 casos nuevos, 380 totales** para
  comprobar el snapshot de la evaluación, lecturas obsoletas y rechazos
  sin escrituras. Pasaron **4 suites/260 pruebas sin conexión (14.090 s)**,
  compilación del arnés, ESLint, formato y diff --check. Sin cambios de
  runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-evaluación-de-la-ventana-de-lectura-bloque-124).
- El bloque **123** parte de `52fed9c` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Evalúa la ventana del intento histórico
  persistido en el mismo snapshot de la puerta, reserva, observaciones
  y acreditación. La cota viene de un colaborador local explícito.
  Pasaron **16 casos nuevos** y **5 suites/311 pruebas focalizadas
  (18.701 s)** con dobles, más build, compilación del arnés, ESLint, formato
  y diff --check. Lectura interna `OBSERVED_ONLY`.
  [Contrato](./ownership-archive-preparation.md#evaluación-del-intento-histórico-en-un-snapshot-bloque-123).
- El bloque **122** partió de `3ca2d7f` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **365/365 casos en primera pasada
  (198.656 s)** en Mongo 8.0.34 local, un miembro y dos clientes por caso,
  incluidos los 13 de acreditación. Se verificó la ausencia de los 365
  namespaces, se retiró el contenedor y el puerto 27018 quedó libre a las
  **13:12:52 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-accreditation-mongo-122.json).
- El bloque **121** parte de `8dc6ddd` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **13 casos nuevos, 365 totales** en
  el arnés opt-in. Cubren provisión, rollback, carreras con las dos
  invalidaciones, snapshot anterior y respuesta perdida tras commit.
  Pasaron **3 suites/124 pruebas sin conexión (9.159 s)**, compilación del
  arnés, ESLint, formato y diff --check. Sin cambios de runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-acreditación-del-perfil-de-origen-bloque-121).
- El bloque **120** parte de `89822d4` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade provisión inmutable y relectura de la
  acreditación de una revisión existente. La primera escritura cerca los
  controles compartidos en la misma transacción. Pasaron **12 casos nuevos**
  y **4 suites/244 pruebas focalizadas (10.176 s)** con dobles, más build,
  compilación del arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#provisión-local-de-acreditación-del-perfil-bloque-120).
- El bloque **119** parte de `8f2abfa` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el evaluador puro de vigencia para
  la lectura del origen de un intento histórico. Exige acreditación de la
  revisión, cota acreditada para el intento y margen estricto. El resultado
  sigue `OBSERVED_ONLY`. Pasaron **20 casos nuevos** y **4 suites/205 pruebas
  focalizadas (15.337 s)** sin conexión, más build, compilación del arnés,
  ESLint, formato y diff --check.
  [Contrato](./animal-transfer-stable-s3-cut.md#ventana-local-de-lectura-del-origen-bloque-119).
- El bloque **118** partió de `9a4d079` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **352/352 casos en primera pasada
  (190.371 s)** en Mongo 8.0.34 local, un miembro y dos clientes por caso,
  incluidos los 19 de persistencia. Se verificó la ausencia de los 352
  namespaces, se retiró el contenedor y el puerto 27018 quedó libre a las
  **12:52:08 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-observation-mongo-118.json).
- El bloque **117** parte de `7877bd3` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **19 casos nuevos, 352 totales** en
  el arnés opt-in. Incluye confirmación del conjunto, rollback de las siete
  escrituras, carreras y relectura después de perder la respuesta del commit.
  Pasaron **4 suites/288 pruebas sin conexión (13.634 s)**, compilación del
  arnés, ESLint, formato y diff --check. Sin cambios de runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-persistencia-del-conjunto-de-origen-bloque-117).
- El bloque **116** parte de `6868af7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Guarda el conjunto de origen en el archivo
  del manifiesto con los cuatro fences de la reserva y los dos del perfil
  en la misma transacción. La relectura y el replay exacto son locales.
  Añade **15 casos**. Pasaron **8 suites/464 pruebas (19.550 s)** y,
  tras añadir la última comprobación, **27/27** en la suite de la guarda.
  Build, compilación del arnés, ESLint, formato y diff --check correctos.
  Sigue `OBSERVED_ONLY`, fuera del grafo HTTP.
  [Contrato](./ownership-archive-preparation.md#persistencia-del-conjunto-de-origen-bloque-116).
- El bloque **115** parte de `49e56a7` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el validador del conjunto de observaciones
  de origen y reutiliza el constructor del enlace en el observador. Conserva
  hashes V1 y `OBSERVED_ONLY`. Pasaron **12 casos nuevos** y **4 suites/213
  pruebas focalizadas (15.623 s)** con dobles, más build, compilación del arnés,
  ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#conjunto-de-observaciones-de-origen-bloque-115).
- El bloque **114** partió de `902d38e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **333/333 casos en primera pasada
  (199.22 s)** en Mongo 8.0.34 local, un miembro y dos clientes por caso,
  incluidos los 12 de la guarda del perfil. Se verificaron los 333 namespaces
  ausentes, se retiró el contenedor y el puerto 27018 quedó libre a las
  **12:13:03 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-profile-fence-mongo-114.json).
- El bloque **113** parte de `68bb89e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **12 casos nuevos, 333 totales** en
  el arnés opt-in. Cubren rollback, conflictos nativos y ambos órdenes
  frente a invalidación individual y compartida. Pasaron **3 suites/186
  pruebas sin conexión (13.815 s)**, compilación del arnés, ESLint, formato
  y diff --check. Sin cambios de runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-la-guarda-del-perfil-de-origen-bloque-113).
- El bloque **112** parte de `513dadf` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade una guarda interna que escribe sobre
  la revisión exacta del perfil y su generación activa en una transacción
  del llamador. Cubre las dos rutas de invalidación, sin emitir permisos
  ni conectar el flujo HTTP. Pasaron **17 casos nuevos** y **4 suites/232
  pruebas focalizadas (15.172 s)** con dobles, más build, compilación del
  arnés, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#guarda-transaccional-del-perfil-de-origen-bloque-112).
- El bloque **111** partió de `8f6884e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Pasaron **321/321 casos en primera pasada
  (170.196 s)** en Mongo 8.0.34 local con un miembro y dos clientes por
  caso, incluidos los 17 de perfil e invalidación. Se verificó la ausencia
  de los 321 namespaces, se retiró el contenedor y el puerto 27018 quedó
  libre a las **11:35:25 -05:00 del 2026-11-08**. Sin cambios de runtime
  ni del arnés. **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-profile-mongo-111.json).
- El bloque **110** parte de `2a40a0e` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Prepara **17 casos nuevos, 321 totales** en el
  arnés opt-in. Cubre invalidación individual y compartida, carreras,
  snapshot y respuesta perdida. La colección técnica queda en la lista
  de limpieza del namespace desechable. Pasaron **3 suites/169 pruebas sin
  conexión (11.940 s)**, compilación del arnés, ESLint, formato y diff --check.
  Sin cambios de runtime.
  [Alcance](./ownership-archive-preparation.md#arnés-de-invalidación-del-perfil-de-origen-bloque-110).
- El bloque **109** parte de `1509f0a` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade el lector Mongo de estado y la
  invalidación condicionada por revisión o generación compartida. Una
  escritura de mayoría bloquea a los selectores de esa generación.
  Pasaron **9 pruebas nuevas** y **4 suites/195 pruebas focalizadas
  (10.843 s)** con dobles, más build, compilación de arneses, ESLint,
  formato y diff --check. Queda pendiente la provisión operativa.
  [Contrato](./ownership-archive-preparation.md#estado-e-invalidación-del-perfil-de-origen-bloque-109).
- El bloque **108** parte de `53edbf9` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Enlaza los dos hashes V1 a una revisión activa
  del perfil por ID, hash y selector exacto. Relee el perfil tras cerrar el
  stream y luego la reserva original. Resultado en memoria `OBSERVED_ONLY`.
  Pasaron **15 pruebas nuevas** y **4 suites/250 pruebas focalizadas
  (16.911 s)** con dobles, más build, compilación de arneses, ESLint, formato
  y diff --check.
  [Contrato](./ownership-archive-preparation.md#enlace-de-la-observación-con-la-revisión-del-perfil-bloque-108).
- El bloque **107** parte de `30d9772` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Clasifica cifrado, clase y restauración del
  mismo GET original en una observación ligada al hash fijo V1. La clase
  omitida queda condicionada a acreditar S3 directo. El resultado queda
  en memoria como `OBSERVED_ONLY`. Pasaron **22 pruebas nuevas** y
  **7 suites/376 pruebas focalizadas (19.005 s)** con transporte sintético.
  Build, compilación de arneses, ESLint, formato y diff --check correctos.
  [Contrato](./ownership-archive-preparation.md#clasificación-de-almacenamiento-de-la-fuente-original-bloque-107).
- El bloque **106** parte de `876d467` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Define el perfil objetivo de legibilidad del
  origen y su invalidación frente a futuros permisos. Alcance inicial
  propuesto `STANDARD`/`SSE-S3` en S3 directo, con principal y controles
  operativos acreditados por revisión. Siete respuestas sintéticas
  verificaron los campos disponibles en el SDK. Referencias y diff --check
  correctos. Sin cambios de runtime.
  [Contrato](./animal-transfer-stable-s3-cut.md#perfil-operativo-de-legibilidad-e-invalidación-bloque-106).
- El bloque **105** parte de `100ff82` en `codex/animal-transfer-planning`
  con árbol e índice limpios. Añade un GET completo de la versión original
  con `EventHold=OFF` explícito, modo `COMPLIANCE`, verificación de bytes
  y relectura de la reserva tras cerrar el stream. La observación conserva
  `OBSERVED_ONLY` y queda en memoria. Pasaron **31 pruebas nuevas** y
  **7 suites/354 pruebas focalizadas (23.746 s)** con transporte sintético,
  además de build, compilación de arneses, ESLint, formato y diff --check.
  [Contrato](./ownership-archive-preparation.md#lectura-de-la-versión-original-y-fecha-fija-bloque-105).
- El bloque **104** parte de `1497b29` con árbol e índice limpios. Define el
  criterio técnico para la fuente original. Se requiere fecha fija
  `COMPLIANCE` con `EventHold=OFF` explícito, lectura completa de la misma
  versión y un perfil operativo que acredite legibilidad durante el efecto.
  Con transporte sintético, el SDK instalado perdió `EventHold` en XML
  y un middleware de GET versionado distinguió `ON`, `OFF` y ausencia
  sin consumir el stream. Pasaron las seis variantes y **2 suites/91
  pruebas focalizadas (9.298 s)**. Bloque de contrato, sin cambios de runtime.
  [Contrato](./animal-transfer-stable-s3-cut.md#protección-y-legibilidad-de-la-fuente-original-bloque-104).
- El bloque **103** partió de `3733359`
  (`test(animal-transfers): prepare source retention Mongo coverage`) en
  `codex/animal-transfer-planning`, con árbol e índice limpios.
- El **103** validó **304/304 casos en primera pasada (166.514 s)** en Mongo
  8.0.34 local, un miembro y dos clientes por caso, con lector sintético.
  Pasaron los 17 casos del reporte. Se verificó la ausencia de los 304
  namespaces, se retiró el contenedor y el puerto 27018 quedó libre a las
  **10:30:20 -05:00 del 2026-11-08**. Sin cambios de runtime ni del arnés.
  **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-source-retention-mongo-103.json).
- El **102** prepara **17 casos nuevos, 304 totales**, en el arnés opt-in.
  Cubren confirmaciones concurrentes, rollback, invalidación y pérdida de la
  respuesta después del commit. La lectura de retención es sintética.
  [Alcance](./ownership-archive-preparation.md#arnés-del-reporte-de-retención-de-origen-bloque-102).
- Pasaron **4 suites/243 pruebas sin conexión (12.290 s)**, incluido el
  conteo estático de 304 casos. Compilación de arneses, ESLint, formato de
  cuatro TS y diff --check correctos.
- El **101** guarda el primer reporte en el archivo del manifiesto tras
  revalidar digest, bytes e intención original. Instala el campo con CAS y
  cuatro fences en una sola transacción. La relectura comprueba la reserva y
  el propietario esperado del bucket y recupera el reporte histórico sin S3,
  incluso después de la fecha reportada. Sigue `OBSERVED_ONLY`, sin evidencia
  de legibilidad, corte, retención utilizable ni permiso.
  [Contrato](./ownership-archive-preparation.md#persistencia-del-reporte-de-retención-de-origen-bloque-101).
- El 101 añade **19 pruebas**. Pasaron **5 suites/257 pruebas focalizadas
  (15.327 s)** y **116 suites/3011 pruebas de transferencias (67.260 s)**.
  La repetición con localhost resolvió el bloqueo del sandbox en cinco
  suites HTTP. Persistencia y lector simulados. Build, compilación de
  arneses, ESLint, formato de 12 TS y diff --check correctos.
- El **100** consulta `GetObjectRetention` para el `VersionId` original con
  propietario esperado. Revalida el anclaje local después de la respuesta y
  devuelve modo COMPLIANCE y fecha reportada.
  [Contrato](./ownership-archive-preparation.md#observación-de-retención-de-la-fuente-histórica-bloque-100).
- El 100 añade **26 pruebas**. Pasaron **6 suites/279 pruebas focalizadas
  (16.935 s)**, build, compilación de arneses, ESLint y formato de siete TS.
  La validación usó dobles de Mongo y SDK. La corrida real del 99 valida el
  anclaje anterior a esta lectura.
- El **99** validó **287/287 casos en 148.938 s** en Mongo 8.0.34 local,
  un miembro y dos clientes. Incluye los 23 casos de anclaje del 98. En la
  primera corrida pasaron 252 y 35 se detuvieron al crear índices por espacio
  insuficiente en el volumen temporal de 1 GiB. La repetición usó 2 GiB con
  las mismas 30 huellas de código y configuración. Ambas corridas verificaron
  la ausencia de sus 287 namespaces y retiraron su contenedor. El puerto
  27018 quedó libre a las **15:59:12 -05:00 del 2026-11-07**.
  **Autorización utilizada y cerrada.** [Evidencia](./validation/transfer-source-anchor-mongo-99.json).
- El **98** prepara **23 casos nuevos, 287 totales**, en el arnés opt-in.
  Cubren pertenencia, páginas cortas, digest completo, lectura final y carreras
  entre clientes. Una barrera antes de la última transacción distingue el
  rechazo por invalidación previa de una observación emitida desde un snapshot
  ya abierto. Pasaron **3 suites/129 pruebas sin conexión (10.857 s)**,
  compilación de arneses, ESLint, formato de cuatro TS y diff --check.
  [Alcance](./ownership-archive-preparation.md#arnés-del-anclaje-histórico-bloque-98).
- El **97** implementa `anchorHistoricalSource`. Recorre el manifiesto hasta
  las páginas vacías, comprueba pertenencia por ID y hash de archivo y compara
  el digest completo. Una transacción final de solo lectura relee digest
  persistido, intención histórica y observación de bytes bajo la reserva original.
  El anclaje devuelve referencias y hashes con `OBSERVED_ONLY`. Cobertura,
  corte y retención siguen `NOT_ASSESSED`, y los permisos `NOT_AUTHORIZED`.
  [Contrato](./ownership-archive-preparation.md#anclaje-local-de-la-fuente-histórica-bloque-97).
- El 97 añade **16 pruebas**. Pasaron **6 suites/269 pruebas focalizadas
  (14.670 s)** y **146 suites/3179 pruebas en la regresión seleccionada
  (76.261 s)**. La repetición con localhost habilitado resolvió el bloqueo del
  sandbox en las suites HTTP. Build, compilación de arneses, ESLint, formato de
  seis TS y diff --check correctos. Las pruebas usaron dobles y HTTP local.
  **Ocho suites globales heredadas siguen como deuda**.
- El bloque **96** contrastó código y matriz W01–W14 y precisó la evidencia
  necesaria para cada etapa. El permiso por intento exige pertenencia al
  manifiesto, fuente exacta conservada y cobertura efectiva de escritores
  sobre el selector y el destino. El commit exige el conjunto completo.
  Pendientes el productor de evidencia y la garantía operativa. Las huellas
  y observaciones existentes siguen siendo anclas locales. Validación estática
  de referencias, diff y consistencia del contrato.
  [Contrato de evidencia por ítem](./animal-transfer-stable-s3-cut.md#evidencia-por-ítem-antes-de-autorizar-una-copia-bloque-96).
- El bloque **95** validó **264/264 escenarios en primera pasada (154.043 s)**,
  incluidos los 31 de puerta e intentos del 94. Mongo 8.0.34 local, un miembro
  y dos clientes con datos y objetos sintéticos. Las 28 huellas SHA-256 de
  runtime, arnés y configuración coinciden antes y después. Los **264 namespaces
  se verificaron ausentes** y quedaron admin/config/local antes de retirar
  `animalrecord-copy-records-mongo-test-e3f9683`. El puerto 27018 quedó libre el
  **2026-11-07 15:08:42 -05:00**. Se inició Docker Desktop y se usó la imagen
  de caché. **Autorización utilizada y cerrada.**
  [Evidencia](./validation/transfer-copy-records-mongo-95.json).
- El bloque **94** amplió el arnés opt-in a 20 colecciones en la BD desechable
  y añadió casos de transacciones, replay, revocación, rollback, carreras e
  índices de puerta e intentos. Pasaron **3 suites/180 pruebas sin conexión
  (21.547 s)**, compilación de arneses, ESLint y formato de cinco TS y diff --check.
  [Alcance](./ownership-archive-preparation.md#arnés-de-puerta-e-intentos-bloque-94).
- El bloque **93** implementó puerta técnica y declaraciones INITIAL/INTENDED
  persistidas en filas acotadas de `animal_transfer_copy_records`. Reutiliza el
  repositorio/tx de captura, reserva original y cuatro fences; CAS de puerta e
  intento atómicos. Puerta común por ítem/reserva, revocación anterior a abrir,
  sin reapertura; unicidad de identidad/ordinal, replay y respuesta perdida solo
  de metadatos. Relectura read-only, período inicial ACTIVE y ningún CLOSED.
  Modelo/índices declarados sin DDL/TTL/autoCreate/autoIndex; módulo explícito
  fuera del grafo, puerto por useExisting. Caminos anteriores conservan requisitos.
  **Sin grant, transporte o retry persistido:** referencias JSON de autorización
  se rechazan; no existen predecesores autorizados durables que releer.
  [Contrato implementado y límites](./ownership-archive-preparation.md#puerta-e-intentos-intended-persistidos-bloque-93).
- Base técnica previa: **92**, definición pura de intento por envío/retry, ligada
  a intención histórica/staging y binding originales; referencia plana de permiso
  aportada no demuestra autorización. 38 nuevas, 3/135 sin conexión.
  [Contrato objetivo pendiente](./ownership-archive-preparation.md#contrato-de-intento-físico-de-copia-bloque-92).
  **81–89** implementaron digest local y observaciones/intenciones de origen,
  histórico y staging persistidas. No prueban cobertura, corte o conservación.
  CAPTURE_SEALED/READY, snapshot, HEAD, digest o MATCH no conceden permisos.
  No lease exclusivo de captura: dos callbacks pueden repetir una página.
- El ensayo **91** anterior validó 233/233 casos y cerró su autorización.
  [Evidencia](./validation/transfer-staging-bytes-mongo-91.json).
- Siguiente paso: reunir con el administrador de AWS la evidencia de un
  alcance verificable, empezando por la versión que corre en Lightsail y
  los procesos y permisos con acceso de escritura a S3. Cotejar el paquete
  con `preflight` y completar los destinos e identidades del ensayo con la
  matriz del bloque 279. Toda inspección o ensayo en AWS requiere
  autorización específica.
  Mantener la incertidumbre de permisos antiguos sin prueba independiente.
  Quedan pendientes la verificación independiente de que la lista esté
  completa, la cobertura de rutas antiguas y externas, la provisión de la
  clave y los permisos del entorno.
  Mantener la guarda inicial.
- Límites: «continúa» no autoriza Mongo/S3/AWS/Docker reales, migraciones,
  despliegue, commit o push. No Atlas/Mongo existente 27017. Los **120 casos de
  medios siguen no autorizados** («Solo dejarlo preparado»);
  [alcance](./animal-media-promotion-verification.md).
- Invariantes: MAY_RUN, error/edad/lease vencido/token ausente/HEAD/snapshot no
  prueban cierre remoto o rollback. Revocar no resuelve permisos previos ni
  autoriza reenviarlos. PENDING sin lease/recibo no prueba ausencia de I/O previo.
  Recuperación solo previa al permiso; mantener guarda inicial y V1, no fabricar
  CLOSED, convertir preparaciones o liberar por error. nameHistory guarda nombres.
  Leer estrategia/técnica médica antes de planificar/cambiar IA; descartar
  funcionalmente no acredita cancelación de AWS.
- Objetivo aprobado aún pendiente: expediente exacto de solo lectura para dueño
  anterior y copia completa independiente para destinatario; retención/corte,
  integración del commit, históricos/permisos/recuperación, aceptación pública y push
  real. Vencimiento, cancelación, máximo de animales y ubicación del histórico
  permanecen abiertos.
- Frontend: [guía central](./frontend-animal-transfer-foundations.md).
  Los contratos de lectura incluyen los estados de cierre interno. La selección
  no vacía sigue 409 sin efectos y solo rechazo total PENDING habilitado.
  Solicitud pendiente no bloquea escrituras; conservar éxitos, incluido PUT
  animal primitivo.
- Forma acordada: bloques funcionales completos y documentación centralizada;
  verificaciones focalizadas y regresión amplia solo cuando el impacto la justifique.

## Features registrados

| ID  | Feature                                               | Estado                                                        | Estrategia                                                   |
| --- | ----------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| F01 | Transferencia de uno o varios animales entre usuarios | Desarrollo iniciado por bloques; flujo completo no habilitado | [animal-transfer-strategy.md](./animal-transfer-strategy.md) |

## Forma de trabajo

1. Registrar requerimiento y reglas en la estrategia del feature.
2. Separar decisiones confirmadas, propuestas y pendientes.
3. Cerrar contratos backend/frontend y matriz de permisos.
4. Implementar por bloques revisables en ramas `codex/`, evitando trabajo directo
   sobre `main`. Cada bloque registra pruebas, migraciones e impacto móvil.
5. Validar con datos de prueba y escenarios de fallo; desplegar por etapas.
6. Actualizar este tablero y entregar instructivo específico para Flutter.

## F01: secuencia de ejecución propuesta

| Bloque | Trabajo                                                          | Dependencia | Criterio de cierre                                                                                                 | Estado                                                                                                                                                  |
| ------ | ---------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0      | Barrido del backend y decisiones de negocio                      | Ninguna     | Historial, OTP, parciales y vencimiento acordados                                                                  | Historial/OTP/parciales confirmados; vencimiento y cancelación pendientes                                                                               |
| 1      | Política de acceso y protección de cambios de propietario        | 0           | Lecturas/escrituras por actor autorizadas; CRUD general no transfiere                                              | Completado: propiedad actual; histórico y bloqueos corresponden al bloque 2                                                                             |
| 2      | Modelo de periodos/archivos históricos y retención S3            | 0, 1        | Antiguo dueño conserva todo el corte; nuevo dueño recibe copia completa con jerarquía existente; migración probada | En progreso: periodos/lock, copias, coordinación HTTP y captura paginada del periodo inicial; corte S3, antecedentes, activación y consultas pendientes |
| 3      | Motivos, seeder y buscador de destinatarios                      | 0, 1        | Catálogo idempotente y búsqueda mínima paginada; preparada para identificación                                     | Completado en backend; sin despliegue ni integración Flutter                                                                                            |
| 4      | OTP de transferencia y confirmación idempotente                  | 0, 1, 3     | Prueba de autorización temporal, limitada y consumida una vez                                                      | EMAIL/PHONE y consumo con solicitud idempotente implementados; social y validación real pendientes |
| 5      | Configuración push nueva, bandeja, dispositivos, outbox y worker | 0, 1        | Backend y Flutter integrados; avisos persistidos aun con push fallido; entrega recuperable                         | Avisos/outbox de creación, bandeja y registro/baja de dispositivos implementados; worker y push pendientes |
| 6      | Solicitudes y aceptación/rechazo por animal                      | 2, 4, 5     | Cambio consistente por animal; copia S3 recuperable; estados parciales                                             | Crear/listar/consultar y rechazo total implementados; aceptación y traspaso pendientes |
| 7      | Historial/consultas y contrato final Flutter                     | 6           | Actual, histórico y destinatario pendiente separados; campanita/card coherentes                                    | Pendiente                                                                                                                                               |
| 8      | Integración y despliegue controlado                              | 7           | Pruebas funcionales, concurrencia, reinicios y regresiones aprobadas                                               | Pendiente                                                                                                                                               |

No comenzar por un cambio directo de `ownerId`: los bloques de acceso e histórico
son dependencias del comportamiento pedido. No se fija duración hasta cerrar
reglas de histórico, infraestructura móvil y comportamiento de parciales.

## Registro de decisiones

| Fecha      | Registro                                                                                                               | Estado                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 2026-10-25 | El propietario selecciona uno o varios animales, destinatario y motivo; OTP antes de finalizar                         | Requerimiento recibido                                                       |
| 2026-10-25 | El destinatario puede aceptar todos, algunos o ninguno; los no seleccionados se rechazan al finalizar su respuesta     | Confirmado por el usuario                                                    |
| 2026-10-25 | Antiguo dueño conserva toda la información exacta hasta el traspaso; incluye diario, fotos, audio y perfil             | Confirmado por el usuario                                                    |
| 2026-10-25 | Nuevo dueño recibe copia completa en su carpeta S3 respetando la jerarquía existente                                   | Confirmado por el usuario                                                    |
| 2026-10-25 | Campanita, card inicial y push; no existe configuración previa de Firebase/push en frontend                            | Confirmado por el usuario; implementación nueva                              |
| 2026-10-25 | No se encontró historial de propietarios ni módulo push/campanita en este backend                                      | Hallazgo del barrido                                                         |
| 2026-10-25 | OTP al correo o SMS según el registro actual; confirma identidad e intención; backend valida propiedad de cada animal  | Confirmado por el usuario; caso de uso separado del registro                 |
| 2026-10-25 | Envío de datos de negocio al Finalizar; no exigir antes un hash del contenido vinculado al OTP                         | Contrato de planificación acorde al propósito de OTP aclarado por el usuario |
| 2026-10-25 | Solicitud pendiente permite modificaciones; bloqueo comienza al confirmar aceptación y durante aplicación del traspaso | Confirmado por el usuario                                                    |
| 2026-10-25 | Plazo de respuesta y cancelación                                                                                       | Pendientes expresos; no implementar un valor por defecto sin aclaración      |
| 2026-10-25 | Estrategia médica actualizada con conservación histórica y copia por transferencia                                     | Regla documentada; código pendiente                                          |
| 2026-10-25 | Permisos compartidos, desafío OTP separado y outbox recuperable                                                        | Diseño técnico propuesto                                                     |
| 2026-10-25 | Reutilizar correo/OTP del registro existente; no redefinir canal de envío                                              | Ratificado por el usuario                                                    |
| 2026-10-25 | Esperar que el propietario termine o descarte análisis/revisiones IA antes de aceptar el traspaso                      | Confirmado por el usuario                                                    |
| 2026-10-25 | Solo animales activos; los inactivos no se transfieren                                                                 | Confirmado por el usuario                                                    |
| 2026-10-25 | Devolver información principal e identificación del destinatario para el contraste de cédula en Flutter                | Confirmado por el usuario; respuesta sin credenciales/códigos                |
| 2026-10-25 | Hoy no hay accesos especiales para otros perfiles; veterinarios se contemplarán a futuro                               | Confirmado por el usuario                                                    |
| 2026-10-25 | Otro no requiere descripción ni un campo adicional                                                                     | Confirmado por el usuario                                                    |
| 2026-10-25 | Usuario indica campo básico de propietarios previos; segunda revisión local no lo encuentra en modelo/schema/DTO/mapeo | Reconciliar dato legacy antes de migrar, conservándolo si existe             |
| 2026-10-25 | Usuario aclara que recordaba `nameHistory`; conservar nombres y crear propiedad separada                               | Aclaración cerrada                                                           |
| 2026-10-25 | Usuario autoriza comenzar desarrollo y registrar tareas/pruebas/contexto en cada bloque                                | En ejecución                                                                 |

## Pendientes que requieren definición

- Vencimiento de solicitudes y posibilidad/alcance de cancelación.
- Límite configurable de animales por solicitud, sin cifra aprobada.
- Ubicación del histórico y agrupación de cards en la interfaz.

Reutilizar el OTP de registro es una decisión cerrada. Revisar las variantes de
cuenta del flujo efectivo durante la integración, sin pedir nuevamente definir
canal ni desarrollar un transporte de correo/SMS paralelo.

No volver a preguntar decisiones ya confirmadas ni dar por aprobadas las
propuestas técnicas solo por estar documentadas.

## Entregables de esta planificación

- Estrategia con evidencia del código, riesgos concretos, contratos preliminares
  y matriz de pruebas.
- Tablero de fases y decisiones en este documento.
- Checkpoint de implementación descrito a continuación; sin migración, cambios
  de infraestructura ni escrituras en datos productivos.

## Checkpoint de implementación: 2026-10-25

Rama: `codex/animal-transfer-planning`. Primer checkpoint en `e7cccad`; periodos y
lock en `991eeb8`; preparación de archivos en `e7db2b2`, presentes en el historial
local al retomar. Coordinación de escritores en `0678850` (usuario confirmó la
subida). Preflight/captura interna en `93ed9b9` y aislamiento de medios en
`92322a3`, y migración interna legacy en `d6e2b53`, presentes al retomar y con
subida confirmada por el usuario. Recuperación técnica/inventario en `cdc32b2`,
presente al retomar con árbol limpio. Journal de operaciones confirmado en
`549ec89`. Fence transaccional/recuperación previa al callback confirmado en
`e3be10f`. Arnés opt-in confirmado en `8ffe44c`; validación real local y
documentación confirmadas por el usuario en `0c2a1ea`; importador de antecedentes
confirmado en `ebf6fe1`; plan de referencias confirmado en `789e4ac`, HEAD y
origin/codex/animal-transfer-planning al retomar el subbloque 14, con árbol limpio.
Materialización confirmada por el usuario en `7dafada`; generaciones confirmadas
en `5bcc64d`; registro de medios confirmado en `d731350`, HEAD y referencia
origin coincidentes al retomar el subbloque 17, con árbol limpio.
Revalidación de metadatos confirmada en `12d0390`, HEAD y referencia origin
coincidentes al retomar el subbloque 18, con árbol limpio; no se hizo fetch.
Observación S3 confirmada en `f09632c`, HEAD y referencia origin coincidentes al
retomar el subbloque 19, con árbol limpio; sin fetch. Subbloque 19 cerrado el
2026-10-26; los registros anteriores conservan su fecha/evidencia original.
Identidad de reserva confirmada en `e54fba9`, HEAD y referencia origin coincidentes
al retomar el subbloque 20, con árbol limpio y sin fetch.
Vínculo de preparaciones confirmado en `0bf5d9c`, HEAD y referencia origin
coincidentes al retomar el subbloque 21; árbol limpio, sin fetch.
El agente no hace commits/push/despliegues. El feature sigue
en desarrollo.

### Bloque 1: completado para propiedad actual

- [x] `AnimalAccessPolicy` compartida y exportada por AnimalModule.
- [x] Listado/búsqueda/detalle de animales limitados al usuario autenticado.
- [x] Creación para otro ownerId y cambios de propiedad por PUT rechazados.
- [x] Compatibilidad: PUT acepta ownerId idéntico y mantiene UUID/código.
- [x] Foto y diario autorizados; entryId debe corresponder al animal de la ruta.
- [x] Confirmaciones de fotos/adjuntos validan bucket y ruta del recurso.
- [x] Foto nueva se persiste antes de borrar la anterior; fallo de persistencia
      conserva el archivo previo. Adjuntos repetidos idénticos no se duplican.
- [x] Acceso a animales en documentos médicos reutiliza la política común.
- [x] UserController serializa campos públicos explícitos; modificación de perfil
      ajeno rechazada y consulta por identificación requiere JWT.
- [x] Comprobación de reserva antes de nuevas escrituras: primer subbloque 2.
- [x] Coordinación de escrituras HTTP ya iniciadas: tercer subbloque del bloque 2.
- [ ] Acceso histórico: bloques 2/7.
- [ ] Adaptación de búsquedas por ID/grupo de documentos a periodos de propiedad:
      bloques 2/7; el dueño actual sigue siendo el único autorizado hoy.

### Bloque 3: completado en backend

- [x] Cinco motivos con código estable y UUID determinista, activos y ordenados.
- [x] Seeder insert-only por código; reintentar no sobrescribe personalizaciones.
- [x] `GET /catalogs/animal-transfer-reasons`, con Otro sin comentario.
- [x] `GET /animal-transfers/recipients`, JWT, información principal e identificación.
- [x] Normalización/escape de nombre, 2-100 caracteres, tolerancia de acentos,
      exclusión del remitente y paginación por cursor (20 por defecto, máximo 50).
- [x] Modo IDENTIFICATION reservado, devuelve 400 hasta habilitarlo.
- [x] DTO/Swagger y contrato de Flutter en
      [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).
- [ ] Prueba de seed contra Mongo real y uso desde Flutter: integración futura.

### Bloque 2: primer subbloque completado

- [x] Colección `animal_ownership_periods` separada de `nameHistory`, con un
      único periodo ACTIVE por animal, versión de propiedad y procedencia de la
      fecha inicial.
- [x] Colección interna `animal_ownership_controls`, con `ownershipVersion` y
      reserva atómica por `transferId`; adquirir exige dueño/versión esperados y
      liberar exige el mismo transferId.
- [x] Backfill idempotente al iniciar, por cursor de ID y lotes de 200: usa `Animal.createdAt` cuando existe y lo
      marca como inferido; si no existe conserva fecha desconocida sin inventarla.
- [x] Los animales nuevos inicializan su control y periodo con procedencia
      CREATED. Si falla esa persistencia auxiliar después de guardar el animal,
      se conserva la respuesta exitosa de creación y se registra reparación
      pendiente; el arranque o la siguiente escritura reintentan inicializar.
      Esa reparación usa procedencia inferida. `nameHistory` solo guarda nombres.
- [x] Escrituras de ficha/foto, diario/adjuntos y creación, aceptación,
      reemplazo o eliminación médica consultan el lock. Un lock PROCESSING
      devuelve 409; las lecturas actuales siguen disponibles.
- [x] La política de escritura verifica también existencia y coincidencia del
      control; el inicializador verifica dueño/versión del periodo activo.
      Un error de índice duplicado solo se tolera si existe el estado esperado;
      otro conflicto o fallo de persistencia se propaga.
- [x] Swagger registra el conflicto en ficha, foto, diario/adjuntos y análisis.
      La lectura de grupos médicos ya normalizados sigue disponible con lock;
      la normalización de un registro legacy multi-animal requiere permiso de
      escritura para cada animal afectado.
- [x] Coordinación de escrituras HTTP frente a adquirir reserva: tercer subbloque.
      Sigue pendiente cerrar cargas S3 tardías, captura e integración real antes
      de habilitar aceptación.
- [x] Preparación persistida de instantáneas paginables, manifiesto y copias
      históricas/de preparación: segundo subbloque descrito a continuación.
- [ ] Faltan corte estable, antecedentes retenidos, copia/referencias activas y
      commit de cierre/apertura de periodos.
- [ ] El backfill se probó con repositorios simulados; falta ejecutarlo contra
      Mongo real/replica set antes de despliegue.

### Compatibilidad frontend del subbloque 2

- Contrato anterior: las mutaciones autorizadas podían responder 200/201/204 o
  sus errores existentes; no había estado de bloqueo por transferencia.
- Contrato nuevo: sin cambiar payloads exitosos, una mutación puede responder
  `409` con `The animal is temporarily locked while its transfer is processed`.
  Solo ocurrirá cuando el futuro flujo de aceptación haya adquirido la reserva;
  una solicitud PENDING no bloquea.
- Integración: Flutter debe conservar el formulario local, informar que el
  traspaso está procesándose, refrescar animal/transferencia y no reconstruir ni
  confirmar de nuevo URLs de carga antiguas. Las lecturas no cambian.
- No se agregaron campos a `AnimalResponseDto`, no cambió `ownerId`, UUID,
  código, `nameHistory`, rutas exitosas ni contratos de catálogo/buscador.
- Creación: el body de éxito y el HTTP 201 se conservan aun cuando falle solo
  la inicialización auxiliar posterior; no solicitar recrear el animal.
- Los conflictos de estado inconsistente tienen mensaje propio y no significan
  transferencia en curso. El contrato e instrucciones por ruta constan en
  [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).

### Verificación ejecutada

- `npm run build`: aprobado.
- `npm run build` después del subbloque de periodos/locks: aprobado.
- ESLint de todos los TypeScript modificados: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  30 suites, 206 pruebas aprobadas. Incluye 26 suites médicas/179 pruebas y
  4 suites nuevas/27 pruebas de permisos, almacenamiento, buscador/catálogo y
  serialización pública.
- Regresión amplia después del subbloque 2:
  `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  34 suites y 220 pruebas aprobadas. Incluye upserts idempotentes, comparación
  owner/versión/transferId, backfill sin usar `nameHistory`, HTTP 409 con lectura
  disponible, creación recuperable, fallos de estado inconsistente, backfill por
  lotes y toda la regresión médica seleccionada.
- La regresión emitió un aviso no bloqueante: el runtime/Docker actual usa Node
  20 y el AWS SDK anuncia que versiones publicadas después de la primera semana
  de enero de 2027 requerirán Node 22. No se cambió runtime en este subbloque.
- Suite global exploratoria: 28 suites aprobadas y 8 suites heredadas fallidas
  antes de añadir las nuevas pruebas. Fallos de imports/fixtures/mocks antiguos
  en auth, usuario, animal y generador JWT; no se declara la suite global verde.
- Primer intento en sandbox falló por EPERM al escribir caché de Jest. Las
  verificaciones citadas se ejecutaron fuera del sandbox, sin llamadas a AWS.

### Bloque 2: segundo subbloque, preparación interna de archivos

- [x] `OwnershipArchiveModule` integrado sin controllers ni ejecución automática.
      Colecciones de cabeceras, registros paginables y manifiesto por objeto.
- [x] Ficha, diario/fotos/audio y documentos médicos aceptados individuales:
      copia JSON independiente, hash estable y referencias de archivos.
      Conserva UUID/código/nombres/categorías/extracción/fechas sin IA ni nueva
      numeración; rechaza mezcla de animales, dueños o referencias legacy sin
      normalizar.
- [x] Definición y recursos idempotentes e inmutables. La preparación exige
      reserva y periodo de propiedad coincidentes. Añadir registro/manifiesto y
      sellar se coordinan con transacciones Mongo cortas; exige una ficha y
      conteo exacto antes de copiar.
- [x] Claves deterministas conservando la jerarquía de categorías, documentos,
      revisiones y diario. Histórico separado del origen y preparación separada
      del destinatario; el destino activo se registra pero todavía no se escribe.
- [x] ETag/VersionId fijados; copias con condición de origen y verificación SHA-256
      por streaming del original y de ambas copias, además del tamaño.
- [x] Lotes acotados, leases técnicos por archivo y confirmación por token vigente;
      reanuda después de un fallo/reinicio sin repetir objetos verificados.
      Un lease vencido recupera trabajo; no define vencimiento de transferencias.
- [x] `READY` significa preparación completa, sin publicación/cambio de dueño.
      Una pérdida de reserva, copia corrupta, cuenta inconsistente o worker
      obsoleto no confirma ese trabajo.
- [x] Contrato frontend revisado: ningún endpoint, DTO, URL de carga, respuesta
      exitosa o código HTTP existente cambia. Flutter no requiere ajustes en
      esta etapa. No consumir estados internos ni rutas históricas propuestas.
- [ ] Capturar todo el expediente en vivo bajo coordinación de escrituras en
      curso, comprobar IA pendiente e incorporar antecedentes históricos retenidos.
      El subbloque 4 ya captura el expediente actual del periodo inicial y
      comprueba IA; siguen pendientes corte S3 y antecedentes de otros periodos.
- [ ] Activar referencias y publicar el archivo en el commit de propiedad, con
      permisos de consulta/descarga y retención ante reemplazos/borrados.
- [ ] Recolector de preparaciones abandonadas: esta etapa no borra originales ni
      copias fallidas; quedan para reintento. Requiere ciclo terminal, exclusión
      de workers y revisión de referencias antes de implementar limpieza.
- [ ] Probar transacciones/índices con Mongo replica set y operaciones/versionado
      con S3 real. Verificar IAM, privacidad/lifecycle y límites técnicos antes
      del despliegue. No se cambiaron credenciales, bucket ni datos productivos.

Detalle técnico, requisitos del llamador y limitaciones:
[ownership-archive-preparation.md](./ownership-archive-preparation.md).

Validación de esta etapa:

- `npm run build`: aprobado.
- ESLint de todos los TypeScript modificados/nuevos: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  38 suites, 248 pruebas aprobadas; 4 suites nuevas y 28 casos adicionales frente
  a las 34 suites/220 pruebas del checkpoint `991eeb8`.
- Casos nuevos: independencia del JSON/nombres/códigos/fechas, preservación de
  rutas, deduplicación médica, rechazo de fuentes ajenas/legacy, copia parcial y
  reinicio, idempotencia, control de reserva/lease, integridad de bytes incluso
  con corrupción del mismo tamaño, fuente modificada, cierre incompleto,
  concurrencia de sellado/finalización y animales sin archivos.
- Mongo y S3 se simulan: estas pruebas no demuestran transacciones reales,
  permisos del bucket ni un traspaso integral. Se conserva separada la deuda de
  las ocho suites globales heredadas indicada arriba.

### Bloque 2: tercer subbloque, coordinación de escritores HTTP

Base `e7db2b2`; registrado después en `0678850` por el usuario. Se cierra este subbloque de
coordinación, no el corte completo ni la transferencia.

- [x] `AnimalWriteCoordinator` registra tokens persistidos por animal/operación
      con dueño/versión y ausencia de lock en la actualización atómica. Ficha,
      foto, diario y adjuntos lo usan durante toda la operación esperada.
      Tokens/reserva/ventanas requieren acknowledgement de mayoría; un resultado
      incierto de adquisición no ejecuta el callback ni borra claims a ciegas.
- [x] Adquirir reserva exige cero tokens y ventanas de carga vencidas, en el
      mismo control. Mongo compara con `$$NOW`; no confía en `lockedAt` para
      vencer URLs. Si gana una escritura no se reserva, si gana la reserva
      no se ejecuta el callback de escritura.
- [x] Adquisición multi-animal ordenada/deduplicada antes de mutar; libera solo
      tokens propios al fallar otro animal. No serializa escrituras ordinarias
      ni sustituye versiones/compensaciones existentes.
- [x] `MedicalDocumentWriteCoordinator`: análisis, revisión ACCEPT/REJECT,
      reemplazo y su limpieza, DELETE (todos los animales si legacy compartido),
      polling ANALYZING y normalización legacy de grupos. Relee asociaciones
      bajo tokens; una expansión no reservada aborta antes de mutar.
- [x] GET puros y grupos ya individuales siguen disponibles. Siblings individuales
      no elegidos no requieren token para normalización. Polling vuelve a
      obtener el documento antes de refrescarlo dentro de la operación.
- [x] Rescate PDF espera todas las cargas de páginas con `allSettled` antes
      de devolver fallback si una falla. Conserva categorías, extracción,
      advertencias y reglas clínicas; evita liberar tokens con cargas hermanas vivas.
- [x] URLs conservan 300 s y contrato. Se registra ventana monotónica antes de
      entregarlas, sin liberar el token; la duración se comparte con el firmante.
- [x] Sin TTL de tokens: crash/liberación fallida deja bloqueo conservador de
      transferencias, no de todo CRUD. Fallo de liberar no convierte un guardado
      exitoso en error ni oculta la causa original de una operación fallida.
- [x] Documentados contratos anterior/nuevo e instrucciones de Flutter por ruta
      en [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).
      Cambios: 409 también en polling ANALYZING/REJECT y alcance conservador
      multi-animal legacy; latencia de fallback PDF puede aumentar. Éxitos intactos.
- [ ] Recuperación verificable de tokens huérfanos; no limpiar por antigüedad.
- [ ] Cerrar PUT iniciados antes del vencimiento/efectos S3 inciertos. La ventana
      de URL NO demuestra fin de cargas ya iniciadas ni un corte estable S3.
- [ ] Integración real Mongo replica set/S3 y despliegue de TODOS los escritores,
      con drenaje de peticiones/URLs previas no registradas. No activar reservas
      en un rolling deployment mixto ni declarar transferencia lista.

Detalle de protocolo, límites y recuperación pendiente:
[animal-write-coordination.md](./animal-write-coordination.md).
No cambia `ownerId`, UUID/códigos, `nameHistory`, reglas de IA ni plazo médico de
48 h. No se crean endpoints de transferencia, decisiones, TTL de solicitudes,
reglas de cancelación, migraciones ni modificaciones de infraestructura.

Validación de esta etapa:

- `npm run build`: aprobado.
- `npx eslint` sobre todos los TypeScript modificados/nuevos: aprobado tras
  corregir tipado/estilo de mocks de las pruebas nuevas.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **41 suites, 276 pruebas aprobadas**; 3 suites nuevas y 28 casos adicionales
  frente a las 38 suites/248 pruebas de `e7db2b2`.
- Casos añadidos: operaciones diferidas y dos instancias sin liberar tokens
  ajenos, carrera de adquisición, versión/dueño, rollback de claims multi-animal,
  fallo de operación/liberación, ventana previa a respuesta y monotonicidad,
  asociaciones que cambian, grupos legacy/individuales, HTTP médico y firma
  intacta, polling con 409/lectura disponible y cargas hermanas PDF tras un fallo.
- `git diff --check`: aprobado. Sin AWS/Mongo reales ni despliegue. Las pruebas
  de filtros/repositorios simulados no prueban exclusión distribuida real.
  Sigue separada la deuda de ocho suites heredadas del barrido global previo;
  no se declara suite global verde. Se conserva el aviso del SDK/Node descrito arriba.

### Bloque 2: cuarto subbloque, preflight y captura paginada interna

Base `0678850`, árbol limpio al retomar. Implementación sin controller,
ejecución automática, commit de propiedad ni cambios de datos productivos.

- [x] `OwnershipArchiveSource` y adaptador Mongo de solo lectura. Reutiliza mapeos
      de dominio y lee primario con mayoría; ficha/diario y documentos ACCEPTED
      sin recortar por fechas clínicas, categorías, grupos ni dueño que pudieran
      ocultar asociaciones inconsistentes. Conserva UUID/código/fechas/nombres.
- [x] `OwnershipArchiveCapture.start` adquiere reserva atómica del protocolo
      existente; relee animal activo/dueño/periodo y exige ausencia de escritores.
      No toma como propia una reserva previa sin cabecera, aunque coincida transferId.
- [x] Preflight médico bajo reserva: PENDING_UPLOAD, ANALYZING, REVIEW_PENDING,
      candidatos de reemplazo y estados desconocidos/ausentes bloquean; no
      cancela procesos ni descarta lecturas. REJECTED/FAILED no se archivan ni
      se consideran pendientes.
- [x] Validación paginada de todos los documentos aceptados antes de crear
      cabecera: rechaza legacy multi-animal, dueño ajeno, referencias/extracción
      inconsistentes sin IA ni normalización automática. Si se deniega antes
      de intentar crear archivo, libera solo su reserva para que el dueño resuelva.
- [x] Tras intentar crear archivo, incluso con acknowledgement incierto, conserva
      reserva y permite reintentar la misma definición. No limpia ni permite
      editar un corte parcial por un error técnico. Un fallo de liberación
      previa conserva el error original y registra recuperación pendiente.
- [x] Captura del expediente actual del periodo inicial, con fases ANIMAL→DIARY→
      MEDICAL→COMPLETE, cursor ID/revisión/conteo persistidos. Hasta 100 registros
      por llamada; preflight médico usa páginas pero recorre todo antes de iniciar.
      No se mantiene una transacción larga ni descarga el expediente a memoria.
- [x] Checkpoint por comparación de revisión/COLLECTING y mayoría. Página parcial
      o fallo del checkpoint se reejecuta con IDs/hashes inmutables, sin duplicar
      registros/manifiestos ni inspeccionar S3 otra vez para entradas existentes.
      Instancias concurrentes no regresan cursor ni duplican conteo.
- [x] Sellado exige COMPLETE/conteo persistido, conteo real exacto y una ficha;
      pasa a COPYING. Continúan los lotes de copia ya implementados. Ni COPYING
      ni READY publican histórico, conceden permisos o cambian propietario.
- [x] Versiones de propiedad posteriores a 1 o cualquier periodo CLOSED se
      rechazan hasta importar antecedentes retenidos. No se presentan como
      copia completa incompleta. `nameHistory` sigue conteniendo solo nombres.
- [x] Compatibilidad frontend revisada/documentada: sin cambios de HTTP, DTO,
      URLs, éxito/error o IA en rutas existentes; Flutter no requiere ajustes
      en este subbloque. Modo manual del preparador conserva su contrato; una
      cabecera antigua sin cursor no se adopta ni migra automáticamente.
- [ ] Sigue pendiente el corte S3 ante PUT tardíos/efectos remotos inciertos;
      lo capturado aún NO garantiza un traspaso productivo estable e integral.
- [ ] Sigue pendiente recuperación de tokens/reservas, incluida caída durante
      preflight o adquisición incierta sin cabecera; no se recupera por TTL.
- [ ] La futura decisión multi-animal debe validar el conjunto ANTES de persistir
      decisiones. Este servicio por animal no autoriza rechazos parciales de
      otros animales cuando falla IA ni sustituye OTP/actor/destinatario/estados.

Detalle de uso, paginación, reservas y límites:
[ownership-archive-capture.md](./ownership-archive-capture.md).

Validación de esta etapa:

- `npm run build`: aprobado.
- `npx eslint` sobre todos los TypeScript modificados/nuevos: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **43 suites, 316 pruebas aprobadas**, 2 suites nuevas y 40 casos adicionales
  frente a las 41 suites/276 pruebas de `0678850`.
- Casos nuevos: más de una página por colección y límites exactos/vacíos;
  datos/códigos/nombres/fechas conservados; consulta de todos los estados médicos;
  preflight denegado que libera, legacy normalizable, asociación ajena;
  escritores/URLs/versión/otra reserva; periodo inicial/CLOSED; pérdida de reserva,
  acknowledgement incierto, fallo mid-page/checkpoint y reinicio/concurrencia;
  rechazo de cursores repetidos y archivos manuales; instantánea inmutable y
  guardas de sellado/revisión y lectura primaria/mayoría en los filtros Mongo.
- `git diff --check`: aprobado.
- Mongo y S3 simulados: falta probar replica set, índices, mayoría, transacciones,
  carreras distribuidas, rendimiento y PUT tardíos reales. No se ejecutó
  migración, copia AWS ni despliegue. Sigue pendiente la deuda de ocho suites
  heredadas del barrido global previo; no se declara suite global verde.
- Un intento en sandbox falló por EPERM al renombrar caché de Jest; se repitió
  con permisos y los resultados citados son de ejecuciones completas aprobadas.
  Continúa el aviso no bloqueante SDK/Node ya registrado, sin cambiar runtime.

### Bloque 2: quinto subbloque, aislamiento de cargas nuevas de medios

Base `93ed9b9`, árbol limpio al retomar. Este bloque SÍ modifica comportamiento
de cargas existentes aunque conserve sus JSON. El contrato anterior/nuevo se
escribió antes de implementar y está en
[animal-media-upload-isolation.md](./animal-media-upload-isolation.md).

- [x] `AnimalMediaModule` / `AnimalMediaUploads`: emisión persistida en
      `animal_media_uploads`, claves final/temporal/id únicas, sin TTL ni reciclaje.
      Se reconoce con mayoría antes de entregar la URL. Lecturas primarias con
      mayoría y fijación/sellado condicionados; índices reales pendientes de verificar.
- [x] Nuevas URLs de foto/diario firman PUT solo a `upload-intake/{uploadId}/source`,
      nunca al final. finalUrl conserva jerarquía de foto/diario y los campos
      uploadUrl/finalUrl (+ attachmentId). Firma sigue en 300 s, sin headers nuevos.
      Foto numérica con aleatoriedad para evitar colisiones del mismo milisegundo;
      su valor es opaco, no fecha ni entero de longitud fija para Flutter.
- [x] Confirmación bajo tokens de escritura verifica emisión, scope, MIME/tamaño
      real, ETag/VersionId y SHA-256 por stream. Primera fijación de origen por CAS;
      un competidor recibe la revisión ganadora, no la suya.
- [x] Promoción con CopyObject: condición de origen y destino `IfNoneMatch: '*'`.
      Valida procedencia/uploadId, digest y revisión del final ANTES de sellar y
      persistir referencia. Una copia no confirmada no significa medio guardado.
- [x] PUT tardío/repetido de emisiones nuevas solo altera temporal. Con versionado
      puede copiar revisión fijada; sin versión, un origen cambiado falla sin
      sustituir la fijación ni sobrescribir final.
- [x] Reintento tras timeout/copia remota tardía o error al sellar reconcilia el
      final existente; no copia encima ni borra originales/temporales para adivinar
      resultado. Un ticket leído como sellado solo se verifica, también después
      de CAS si otro request lo selló; no reconstruye su final ausente.
- [x] Foto/diario usan promoción antes del guardado. Idempotencia se mantiene para
      misma confirmación válida. Diario ahora da 409 si el repositorio no guardó
      el adjunto, en lugar de reportar éxito sin persistirlo.
- [x] Confirmación legacy sin registro nuevo conserva comportamiento anterior;
      no gana garantías por repetir confirmación o esperar 300 s. Captura exige
      foto/diario registrados y sellados: preflight de ficha y TODO el diario por
      páginas deniega antes de crear cabecera y libera solo su reserva nueva.
      Inspección del manifiesto verifica final sellado/hash, no solo HEAD.
- [x] Temporales `upload-intake` no pueden usarse como fuentes activas. La copia
      por lotes vuelve a exigir registro protegido. No se activan archivos antiguos
      preparados sin revisar su procedencia; READY sigue sin publicar ni transferir.
- [x] Swagger y guía Flutter registran cambios: finalUrl disponible DESPUÉS de
      confirmar; preview local si antes se consultaba tras PUT; errores 400/409/502
      adicionales; reintentar misma confirmación ante incertidumbre, pedir nueva URL
      si temporal cambió sin versión recuperable. No inferir transferencia por 409.
      No cambia body/éxito/DTO del animal o diario, pero no se declara cambio inocuo
      para todos los clientes: Flutter no está en este repositorio.
- [x] Foto del usuario, BDA/medicina, catálogos y buscador no cambian. No se cambia
      ownerId, UUID/códigos, nameHistory, reglas médicas ni decisiones abiertas.
- [x] Servicio de migración aislada, explícita, paginada/reanudable de medios
      legacy: sexto subbloque. Sin ejecución real/automática ni borrado de originales.
- [ ] Rollout de TODOS los emisores, verificación de índices/privacidad/IAM,
      S3 real y costes/latencia. No requiere ni presupone una política nueva de
      vencimiento de transferencia. No se hicieron llamadas AWS/Mongo productivas.
- [ ] Siguen pendientes: recuperación de tokens/reservas, antecedentes retenidos,
      efectos remotos no cubiertos de otros escritores, permisos/retención,
      limpieza segura, activación y orquestación integral. Una promoción ya en curso
      puede dejar huérfano si compite con borrado; no se promete cancelarla o
      limpiar por TTL. No habilitar aceptación todavía.

Fundamento contrastado con documentación primaria AWS: una URL puede reescribir
su clave; CopyObject admite condición del destino. Referencias en el documento
técnico. El SDK instalado modela esa condición; falta validarla en el bucket real
y no se presupone que todo emulador la implemente.

Validación de esta etapa:

- `npm run build`: aprobado.
- ESLint de todos los TypeScript modificados/nuevos: aprobado.
- `git diff --check`: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **45 suites, 343 pruebas aprobadas**, 2 suites nuevas y 27 casos adicionales
  frente a las 43 suites/316 pruebas de `93ed9b9`.
- Nuevos casos: emisión antes de firma; temporal/final separados; firma/cuerpos y
  jerarquía conservados; PUT tardío; copy timeout completado o pendiente; fallo al
  sellar; competidores; borrado después de sellar y durante fijación; versionado
  y sin versionado; MIME/tamaño/URLs ajenos; corrupción del mismo tamaño;
  no sobrescritura ni reciclaje; confirmación legacy sin marcar protegido;
  mayoría/CAS/proyección de repositorio; preflight legacy que libera; errores
  de persistencia de adjunto y guardas de temporal; Swagger de integración.
- Mongo/S3 simulados: no demuestra mayoría/transacciones ni exclusión distribuida
  real. Se conservan las ocho suites heredadas del barrido global previo como
  deuda separada, sin declarar suite global verde. Sin migración/despliegue/IAM.
  Continúa el aviso no bloqueante Node/AWS SDK del checkpoint anterior.

### Bloque 2: sexto subbloque, migración interna de medios legacy

Base `92322a3`, árbol limpio al retomar. Contrato anterior/nuevo registrado ANTES
de implementar en [animal-media-legacy-migration.md](./animal-media-legacy-migration.md).
Servicio implementado, no migración ejecutada ni feature de transferencia completo.

- [x] `LegacyAnimalMediaMigration` exportado por AnimalMediaModule, sin endpoint,
      worker de arranque ni script productivo. ID/dueño/animal UUID y versión
      positiva; misma definición idempotente, reutilización de ID incompatible denegada.
- [x] `animal_media_migrations` persistido por trabajo con fase/revisión/cursor,
      ID único y sin TTL. Crear trabajo/adquirir reserva es una transacción corta
      snapshot/primary/majority. Exige animal/dueño/periodo ACTIVE coincidentes.
      El ID de reserva usa namespace `media-migration:{id}`, no solicitud de negocio.
- [x] Filtro drenado compartido con reserva de transferencia: cero escritores,
      ausencia de otra reserva y ventanas comparadas con reloj Mongo. No toma
      una reserva sin trabajo ni considera la espera prueba de fin de PUT.
- [x] Fases PROFILE→DIARY→COMPLETED; hasta 20 entradas por llamada, cursor estable
      y proyección de referencias. Rechaza IDs duplicados, cursor regresivo,
      páginas excesivas y cambios no seleccionados. Una entrada puede tener varios
      adjuntos; coste/latencia y cursor por archivo más fino pendientes de evaluar.
- [x] `LegacyAnimalMediaCopier`: ticket determinista por trabajo/fuente, fuente
      única y procedencia de URL/recurso. No emite PUT para migración. Reutiliza
      fijación CAS y copia/sellado verificados; conserva revisión elegida ante
      competidores/reintentos y reconcilia respuesta de copia perdida.
- [x] Fuentes limitadas al mismo dueño/animal/entrada/adjunto; MIME/tamaño/extensión
      se comprueban sin cambiar datos. Medios nuevos no confirmados no se bendicen
      como legacy. Objetos sellados actuales se verifican sin migrarlos otra vez.
- [x] Página confirma SOLO URLs con CAS y ticket sellado/procedencia, cursor y
      revisión en transacción, con fence escrito `mediaMigrationRevision` en
      control. Nunca guarda ficha/entrada completa ni modifica fechas/metadatos.
      La última página libera solo su reserva en la misma transacción.
- [x] Worker obsoleto no modifica referencias tras otro checkpoint/completado.
      Copias ya en curso pueden quedar huérfanas, nunca sobrescribir otro final;
      no se borran originales/copias por adivinar el resultado. Fallos dejan cursor
      y reserva para el mismo ID; no refijan contenido ni desbloquean por edad.
- [x] Compatibilidad frontend documentada en guía/Swagger: migración explícita
      cambia URLs, no IDs. Diario admite subruta sealed para un adjunto existente;
      confirmación canónica idéntica idempotente. URL retirada/cambiada da 409 para
      refrescar, no restaura referencias antiguas. Mismos DTO/cuerpos/éxitos.
      Reserva de mantenimiento también puede dar el 409 existente sin transferencia.
- [x] Sin cambios de ownerId, código/UUID, nameHistory (nombres), medicina,
      catálogos/buscador, foto de usuario ni decisiones de vencimiento/cancelación.
- [x] Detención técnica explícita de migración cuando no es posible recuperar
      revisión legacy: séptimo subbloque. No repara bytes ni declara COMPLETED.
- [ ] Recuperación de tokens huérfanos generales y autorización/integración real
      de recuperación de migración antes de rollout productivo.
- [ ] Rollout Flutter/cachés y TODAS las réplicas; pruebas Mongo replica set de
      rollback/índices/mayoría y S3 reales, privacidad/IAM/costes. Sin ejecución
      productiva, borrado de datos, despliegue ni nuevas dependencias.

Validación de esta etapa:

- `npm run build`: aprobado.
- ESLint de todos los TypeScript modificados/nuevos: aprobado.
- `git diff --check`: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **47 suites y 376 pruebas aprobadas**, 2 suites nuevas y 33 casos adicionales
  frente a las 45 suites/343 pruebas de `92322a3`.
- Casos: definición/ID, reserva drenada y transacciones con mayoría; páginas,
  cursores, duplicados y límites; reanudación/concurrencia; respuesta de inicio,
  copia o checkpoint perdida; PUT legacy tardío con/sin versionado; preservación
  del original y de identidad/metadatos; rechazo de fuente ajena/ausente,
  MIME/tamaño inválidos y carga nueva sin confirmar; procedencia/sellado antes
  de activar; CAS de URL, fence/reserva perdida, worker obsoleto y finalización;
  URL retirada sin restauración, subruta canónica idempotente y sin recreación.
- Mongo/S3/sesiones simulados: las pruebas verifican el protocolo solicitado,
  no rollback real, majority/índices reales ni exclusión distribuida. La deuda
  separada de ocho suites globales heredadas sigue abierta; no se declara suite
  global verde. Aviso SDK/Node no bloqueante, sin cambiar runtime. Sin migración
  real, cambios IAM, despliegue, commit/push ni borrado de datos por el agente.

### Bloque 2: séptimo subbloque, recuperación técnica de migraciones e inventario

Base `d6e2b53`, árbol limpio al retomar. Contrato anterior/nuevo registrado antes
de implementar en [animal-media-migration-recovery.md](./animal-media-migration-recovery.md).
Servicios internos sin controller, cron, ejecución real ni nueva dependencia.

- [x] `stopForRecovery` explícito en LegacyAnimalMediaMigration: ID y solicitud
      UUID, operador, revisión observada, motivo técnico y referencia de evidencia.
      Valida todos los datos antes de delegar. No se dispara por error S3/edad.
- [x] STOPPED terminal técnico separado de COMPLETED y de estados de negocio.
      No acepta detener una migración completada ni reiniciar la misma detenida.
      La revisión obsoleta exige refrescar, no se actualiza silenciosamente.
- [x] Relee animal/dueño/periodo ACTIVE; fase/revisión, auditoría/stoppedAt y
      liberación de SOLO su reserva namespaced con fence escrito van en la misma
      transacción snapshot/primary/majority. Exige ausencia de escritores; no
      retira activeWrites, ventanas, reservas ajenas ni datos del animal/diario.
- [x] Request idempotente por ID de trabajo y payload completo. Repetir tras
      respuesta perdida verifica la misma auditoría sin tocar una reserva posterior.
      RequestId/operador/revisión/motivo/evidencia distintos se rechazan.
- [x] Página y detención compiten por revisión escrita. Una página obsoleta no
      activa referencias ni libera reservas. Copias remotas ya iniciadas pueden
      acabar huérfanas en sus claves exclusivas; no se promete cancelarlas/borrarlas.
      No refija origen, recicla tickets ni revierte páginas ya confirmadas.
- [x] Guarda de confirmación: una copia legacy de migración solo se reconfirma
      si ya es la referencia actual leída por el caso de uso, nunca enviada por
      Flutter como campo nuevo. Evita activar huérfanos preparados o desplazar una
      foto posterior mediante PATCH. Confirmación actual idempotente sin backfill.
      Cargas nuevas no migradas conservan promoción y reintentos anteriores.
- [x] `AnimalWriteRecoveryInventory` exportado desde AnimalMediaModule. Lista
      controles con tokens/reserva por animalId, 20/50 + lookahead, proyección
      mínima y lecturas primario/mayoría; una consulta acotada asocia migraciones
      por ID/dueño/versión y conserva observaciones MISSING/MISMATCH/terminales.
      Sin filtros de edad ni clasificación de huérfanos, sin capacidad de escritura.
- [x] Contrato Flutter/Swagger actualizado: mismos DTO/cuerpos/éxitos; 409 en
      confirmación de copias migradas no actuales exige refrescar, no reactivar.
      Recuperación interna no implica transferencia cancelada/aceptada ni medio
      reparado. No enviar currentUrl/STOPPED/IDs operativos ni crear botones nuevos.
- [x] Sin cambiar ownerId/UUID/código/nameHistory, clínica/categorías/límites,
      foto de usuario, catálogo/buscador ni vencimiento/cancelación de transferencia.
- [ ] No se implementa retirada de tokens generales ni recuperación de reservas
      de captura/archivo/transferencia: sus efectos remotos requieren otro protocolo.
      Inventario no prueba muerte de un proceso ni autoriza force-unlock.
- [ ] Autenticación/autorización del futuro llamador operativo, evidencia real,
      despliegue de guardas en TODAS las réplicas, Mongo replica set/S3 reales,
      costes/privacidad/IAM e integración antes de ejecutar intervención productiva.

Validación de esta etapa:

- `npm run build`: aprobado.
- ESLint de todos los TypeScript modificados/nuevos y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **49 suites y 404 pruebas aprobadas**, 2 suites nuevas y 28 casos adicionales
  frente a las 47 suites/376 pruebas de `d6e2b53`.
- Casos: payload/evidencia explícitos, STOPPED sin trabajo posterior; auditoría,
  scope de reserva/cero escritores y misma transacción; fase/revisión/dueño/periodo
  inconsistentes, respuesta de detención perdida, payload de reintento cambiado,
  página obsoleta; copia tardía sin activación por PATCH, foto actual idempotente
  sin desplazar una posterior; inventario/cursor/límites, proyección/mayoría,
  antigüedad sin limpieza, asociaciones perdidas/ajenas y errores de lectura.
- Mongo/S3/sesiones simulados: verifican protocolo y filtros solicitados, no
  rollback real ni exclusión distribuida. Sigue separada la deuda de ocho suites
  globales heredadas; no se declara suite global verde. Aviso no bloqueante del
  SDK/Node sin cambiar runtime. Sin migración/intervención real, borrado de datos,
  AWS productivo, despliegue, commit/push ni cambios IAM por el agente.

### Bloque 2: octavo subbloque, journal e identidad de operaciones

Base `cdc32b2`. Contrato registrado antes de implementar en
[animal-write-journal.md](./animal-write-journal.md); impacto completo en la guía
central [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).

- [x] AnimalWriteJournalModule importado/reexportado por AnimalModule. Colección
      animal_write_journals con id único e índice instanceId/lifecycle, sin TTL,
      controllers, heartbeat ni ejecución automática de recuperación.
- [x] Identidad aleatoria UUID por arranque del proceso y por operación/token;
      actor, tipo permitido asignado en backend, conjunto ordenado/deduplicado,
      timestamps y estados/versión por claim. No guarda payload, extracción,
      error crudo, archivos, OTP, credenciales o URLs firmadas.
- [x] Autorización previa del conjunto conserva denegaciones antes de journal;
      adquisición sigue comparando dueño/versión/lock actuales. Creación con
      mayoría e INTENT/versión reconocidos antes de intentar claims. Nuevos claims
      enlazan operationId==token e instanceId; no reinterpreta ni elimina legacy.
- [x] ACQUIRE_UNKNOWN explícito ante excepción; si falla registrar, INTENT es
      conservador. No libera el claim incierto ni invoca callback sin todas las
      adquisiciones conocidas y permiso MAY_RUN persistido/condicionado.
- [x] MAY_RUN es posibilidad, no prueba de ejecución. RETURNED/THREW o NOT_INVOKED
      reflejan solo callback local; error no significa rollback. Callback y
      coordinador tienen resultados separados (p. ej. falla ventana tras firmar).
- [x] Liberación solo de claims ciertos; RELEASED requiere acknowledgement,
      RELEASE_UNKNOWN/INTENT inciertos conservan OPEN. Fallos de evidencia/liberación
      posteriores no cambian éxito/error original. LOCALLY_FINISHED requiere
      callback resuelto/no invocado y claims liberados/no tomados; no demuestra
      ausencia de efectos remotos tardíos ni finalización de IA asíncrona.
- [x] Callers de ficha/foto, diario/adjuntos y medicina etiquetados sin alterar
      datos/reglas. GET puros/grupos normalizados, creación inicial de animal,
      foto usuario, auth, catálogos y feedback anónimo siguen sin journal.
- [x] Swagger/guía Flutter: mismos DTO/cuerpos/éxitos, incluido PUT animal
      primitivo. Nuevos fallos de preparación 500/conflicto 409 propio exigen
      conservar/refrescar, sin generar IDs técnicos, reiniciar análisis o duplicar
      por latencia. No aporta idempotencia de negocio ni campos públicos nuevos.
- [x] Lecturas internas primario/mayoría para correlación por operación. Updates
      condicionados por id/instanceId/lifecycle/estado; no recicla IDs, no adopta
      journals previos ni permite scope inicial vacío/duplicado/precompletado.
- [x] Journal/control no compartían transacción en esa base; fencing de nuevas
      adquisiciones y recuperación previa al permiso implementados en subbloque 9.
- [ ] Sigue pendiente recuperación de tokens generales/legacy/con callback
      posible y reservas de archivo; no hay limpieza por edad.
- [ ] Verificación real de índices/mayoría, Mongo replica set/S3, latencia/BSON,
      rollout en TODAS las réplicas y políticas de retención antes de producción.

Validación de esta etapa:

- `npm run build`: aprobado.
- ESLint de todos los TypeScript modificados/nuevos y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **50 suites y 436 pruebas aprobadas**, 1 suite nueva y 32 casos adicionales
  frente a las 49 suites/404 pruebas de `cdc32b2`.
- Casos: orden journal/intención/claim/permiso, identidad/actor/tipo y scope,
  creación/intent/permiso de acknowledgement incierto sin invocar callback,
  adquisición incierta multi-animal sin liberar token desconocido, liberación
  incierta, callback fallido sin inferir rollback ni guardar su error/payload,
  éxito conservado si falla evidencia, ventana tras callback, identidad de proceso,
  guardas Mongo de transición/mayoría/lectura/índices sin TTL, scope inicial,
  metadata nueva y compatibilidad legacy; HTTP 500/409 previo sin mutar negocio,
  PUT/GET y multipart/202 médicos conservados, tipos de polling/rechazo/delete.
- La primera pasada detectó una expectativa nueva incorrecta del test para la
  respuesta primitiva de PUT animal; se corrigió la prueba, NO la serialización
  vigente. La ejecución completa final citada está aprobada.
- Mongo/S3/sesiones simulados: no prueban failover, índices/mayoría reales,
  exclusión distribuida o reconciliación de efectos remotos. Siguen separadas las
  ocho suites globales heredadas; no se declara suite global verde. Aviso SDK/Node
  no bloqueante sin cambiar runtime. Sin migración, recuperación real, AWS
  productivo, borrado de datos, despliegue, commit/push ni cambios IAM por el agente.

### Bloque 2: noveno subbloque, adquisición transaccional y recuperación previa al permiso

Base `549ec89` comprobada en git junto con rama correcta y árbol limpio antes de
editar. El octavo bloque sí estaba confirmado. Servicio interno implementado sin
endpoint, arranque automático, ejecución sobre datos reales ni nuevas dependencias.

- [x] Nuevos journals marcan TRANSACTIONAL_CLAIMS_V1, sin default/backfill del
      campo opcional. Journals anteriores se leen sin atribución y quedan excluidos
      de la recuperación nueva; identidad sola no aporta la garantía transaccional.
- [x] Cada beginWrite enlazado inserta token y autoriza ACQUIRED en la misma
      transacción snapshot/primary/majority. Compara animal/dueño/versión/lock,
      evita token duplicado y exige id/instancia/actor/protocolo/OPEN/NOT_STARTED,
      INTENT/versión y ausencia de permiso previo en journal. Fallar autorización
      aborta el token. La confirmación posterior ACQUIRED no autoriza un INTENT.
- [x] MAY_RUN requiere protocolo nuevo y todas las adquisiciones conocidas;
      escribe permiso/fecha en el mismo journal que compiten adquisición y
      recuperación. No hay callback/S3 en la transacción ni idempotencia de negocio.
      Adquisiciones multi-animal siguen ordenadas antes del callback completo.
- [x] AnimalModule exporta AnimalWriteRecovery. Solicitud explícita UUID por
      operación/instancia/request/operador, motivo técnico y referencia de evidencia
      validada. Solo OPEN con tipo backend conocido, NOT_STARTED/NOT_INVOKED y
      SIN callbackPermittedAt. Una autorización MAY_RUN con respuesta perdida
      conserva esa fecha aun con NOT_INVOKED y nunca se recupera por este protocolo.
- [x] Recuperación terminal y retiro exacto de tokens van juntos en una transacción;
      auditoría por animal conserva estado anterior/tokenRemoved y evidencia.
      Si recuperación gana, adquisición atrasada aborta y MAY_RUN se deniega; si
      adquisición gana, recuperación reintenta/observa el token; si MAY_RUN gana,
      recuperación se rechaza y sus retiradas tentativas no se confirman.
- [x] Reintento idéntico de intervención después de respuesta perdida verifica la
      auditoría sin tocar controles posteriores; solicitud/operador/evidencia/motivo
      distintos se rechazan. No cambia ventanas ni reservas ni retira tokens ajenos;
      identidad legacy/duplicada inconsistente provoca fallo cerrado.
- [x] Compatibilidad central registrada en
      [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md):
      mismas rutas/DTO/cuerpos/éxitos, incluido PUT animal primitivo, con dependencia
      nueva de transacciones Mongo para TODAS las escrituras coordinadas y latencia.
      Conservar 500/409 previos al callback, datos locales, polling sin solapar y
      consulta de estado antes de repetir; no enviar IDs/protocolo/auditoría desde
      Flutter. Un error sigue sin demostrar rollback o ausencia de efectos remotos.
- [x] Sin alterar ownerId, UUID/códigos, nameHistory (nombres), reglas clínicas,
      límite médico de 48 h, foto usuario, auth, catálogo/buscador ni decisiones
      pendientes de cancelación/vencimiento. No habilita transferencia completa.
- [ ] Autorización/autenticación del futuro llamador operativo, rollout en TODAS
      las réplicas y drenaje de antiguas, índices/mayoría/transacciones reales,
      costes/latencia/BSON y políticas de retención antes de producción.
- [ ] Recuperación de journals previos/tokens legacy, UNSPECIFIED, callbacks
      posibles/efectos remotos inciertos y reservas de captura/archivo/transferencia
      requiere otro protocolo. No hay TTL, recuperación automática o reejecución
      del callback. No usar edad ni un error como criterio de retirada.

Detalle de protocolo, carreras y límites:
[animal-write-journal.md](./animal-write-journal.md).

Validación de esta etapa:

- `npm run build`: aprobado, incluido el ajuste final de validación de evidencia.
- ESLint mediante `npm exec -- eslint` de todos los TypeScript nuevos/modificados:
  aprobado; repetido en los dos archivos del ajuste final, aprobado.
- `git diff --check`: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **53 suites y 471 pruebas aprobadas**, 3 suites nuevas y 35 casos adicionales
  frente a las 50 suites/436 pruebas de `549ec89`.
- Tras endurecer el rechazo de saltos de línea finales en evidenceRef, repetición
  focalizada de `test/animal-transfer/application/animal-write-recovery.spec.ts`:
  **1 suite y 13 pruebas aprobadas** (incluidas en el conjunto anterior, no sumar).
- Casos nuevos: adquisición/permiso en transacción común y fence perdido;
  recuperación frente a adquisición y MAY_RUN en ambos órdenes; snapshots
  obsoletos/rollback/reintento simulados; fallo multi-animal sin retirada parcial;
  commits reconocidos de forma incierta, auditoría/idempotencia y payload cambiado;
  journals previos y tokens legacy excluidos, token duplicado y reserva posterior;
  NOT_INVOKED con/sin permiso previo; no autorizar ACQUIRED desde solo journal;
  UUID/motivo/referencia técnica sin URL firmada/texto libre; exports/inyección
  del modelo de journal sin abrir conexiones. Los contratos HTTP previos pasan.
- La primera regresión detectó un operador `$nin` sin implementar en el nuevo
  simulador; se completó el doble y se repitió el conjunto con éxito. Corregidos
  estilo/tipado de expectativas de pruebas. No se alteraron cuerpos exitosos.
- El intento inicial en sandbox falló al renombrar caché Jest (EPERM); las
  ejecuciones citadas se completaron fuera del sandbox. Se mantiene el aviso
  no bloqueante SDK/Node del checkpoint anterior, sin cambiar runtime.
- Mongo/S3/sesiones simulados: no prueban transacciones/majority/índices/failover
  reales ni cierre de efectos remotos. Sigue separada la deuda conocida de ocho
  suites globales heredadas; no se volvió a ejecutar ni se declara verde la suite
  global. Sin migración/intervención real, llamadas productivas AWS/Mongo/S3,
  cambios IAM, borrado de datos, despliegue, commit o push por el agente.

### Bloque 2: décimo subbloque, arnés opt-in de integración Mongo

Base `e3be10f` confirmada con rama correcta y árbol limpio. Se prepara validación
de infraestructura, sin modificar código de ejecución del backend, reglas de
negocio ni las exclusiones de recuperación. En ese checkpoint la suite contra
Mongo aún no se había ejecutado; primera ejecución posterior en el subbloque 11.

- [x] Comandos npm para compilar sin emitir y ejecutar con configuración Jest
      separada. Archivo `.mongo.integration.ts` excluido del patrón `.spec.ts`
      ordinario; no se ejecuta con npm test ni al arrancar el servidor.
- [x] GlobalSetup exige opt-in exacto y URI exclusiva, sin dotenv ni fallback
      a configuración de aplicación. Solo loopback con puerto/replicaSet explícitos,
      sin credenciales/SRV/base seleccionada ni opciones ambiguas. Conexión directa
      a primario y comprobación de topología/sesiones antes de crear colecciones.
- [x] Namespace aleatorio e inmutable por ejecución; dos conexiones independientes,
      modelos/schemas/adaptadores Mongo reales y servicio interno de recuperación.
      No importa AppModule ni dispara seeders, backfills, AWS o migraciones.
- [x] Índices reales solo en la base desechable; marker/UUID/nombre y allowlist
      de colecciones verificados antes de borrarla. Libera barreras/espera operaciones
      observadas/cierra conexiones; rechaza limpieza con identidad inconsistente.
- [x] Once escenarios preparados: índices/sin TTL, adquisición/journal en una
      transacción snapshot/mayoría, rollback de token, carreras con adquisición y
      MAY_RUN en ambos órdenes, rollback multi-animal, exclusiones legacy/permiso
      previo y reintento después de respuesta oculta al llamador tras commit real.
      Esta última inyección no prueba pérdida de paquetes/UnknownTransactionCommitResult.
- [x] Evidencia de comandos limitada a metadatos técnicos, sin documentos/filtros
      o URI. Límites temporales exclusivos de pruebas, sin TTL de tokens ni
      reglas nuevas de cancelación/vencimiento de transferencia.
- [x] Contrato central Flutter actualizado: funcionalidades/rutas/DTO/éxitos/errores
      idénticos, sin ajustes nuevos para móvil y con las instrucciones 8/9 vigentes.
      Sin dependencias nuevas, endpoints de recuperación, privilegios operativos
      implícitos ni habilitación de transferencia completa.
- [x] Once escenarios ejecutados después en el subbloque 11, con entorno y
      resultados registrados. Verificación local de un nodo; no verifica quorum
      multinodo, failover o efectos remotos.
- [ ] Continúan pendientes autorización operativa, recuperación general/legacy/
      callbacks posibles/reservas, S3 tardío, antecedentes, retención y activación.

Contrato operativo y comandos:
[animal-write-mongo-integration.md](./animal-write-mongo-integration.md).

Validación de esta etapa (sin conexiones Mongo):

- `npm run build`: aprobado.
- `npm run test:integration:animal-writes:check`: aprobado. Incluye los archivos
  de la suite real y sus dependencias; no emite ni ejecuta consultas.
- ESLint de todos los TypeScript nuevos: aprobado. Se corrigió la propagación
  del error de limpieza para cerrar conexiones sin sustituir el fallo original.
- `npm run test:integration:animal-writes -- --listTests`: aprobado; descubre
  únicamente `animal-write-protocol.mongo.integration.ts`.
- Comando de integración con ANIMAL_WRITE_MONGO_TESTS=0: rechazo esperado con
  código 1 y mensaje de opt-in desde globalSetup, antes de crear conexiones.
  El primer intento falló por EPERM de caché Jest en sandbox; repetido fuera
  del sandbox se confirmó la guarda esperada. No se activó la suite real.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **54 suites y 490 pruebas aprobadas**, una suite nueva con 19 casos de guardas
  frente a las 53 suites/471 pruebas de `e3be10f`. No incluye los once escenarios
  Mongo pendientes; verifica además que el patrón ordinario no los ejecute.
- `git diff --check`: aprobado.
- Sin ejecución sobre Mongo/S3/AWS, creación/borrado de bases o contenedores,
  migraciones, recuperación operativa real, nuevas dependencias, cambios IAM,
  despliegues, commits ni push por el agente. Las ocho suites globales heredadas
  siguen como deuda separada; no se ejecutó ni se declara verde la suite global.
  El aviso no bloqueante del SDK/Node continúa, sin cambiar runtime.

### Bloque 2: undécimo subbloque, primera validación real Mongo

Base `8ffe44c` confirmada con rama correcta y árbol limpio. Sin modificaciones
de código fuente, pruebas, dependencias ni contratos. Se ejecuta la validación
que quedó preparada en el subbloque 10, sin usar datos/configuración de aplicación.

- [x] Docker Desktop/WSL 2 iniciado con autorización; contenedor exclusivo de
      pruebas, puerto solo 127.0.0.1:27018 y almacenamiento tmpfs, sin volúmenes
      o archivos de aplicación. Imagen oficial por digest exacto registrado.
- [x] MongoDB 8.0.34, FCV 8.0, replica set animalrecord_test con un miembro/primario
      y sesiones. Docker Engine 28.3.2, Linux x86_64; Node v20.18.0, npm 11.0.0,
      Mongoose 8.21.0 y driver MongoDB 6.20.0. Dos conexiones, mismo proceso Jest.
- [x] `npm run test:integration:animal-writes`: **1 suite y 11 pruebas aprobadas**,
      5.194 s. Índices únicos/sin TTL; adquisición y autorización transaccionales
      con snapshot/commit de mayoría; rollback de inserción y multi-animal;
      carreras adquisición/recuperación/MAY_RUN en ambos órdenes; reintento de
      snapshot obsoleto; respuesta de commit ocultada en aplicación, auditoría
      idempotente y reserva posterior preservada; exclusiones legacy/permiso previo.
- [x] No se detectaron fallos del arnés/protocolo ni se alteró código para hacer
      pasar las pruebas. Los once casos son adicionales a la regresión ordinaria,
      no se suman como si esa regresión hubiera ejecutado integración.
- [x] Base aleatoria `animalrecord_write_test_17ddb7fa1953400faeb2218f762cd6e8`
      limpiada por el arnés; consulta posterior por nombre exacto devolvió cero
      bases. Contenedor ID/etiquetas/aislamiento verificados antes de detenerlo
      por ID exacto con --rm. Solo datos sintéticos temporales retirados, sin tocar
      otros contenedores/datos. Imagen conservada en caché para reutilizar.
- [x] Evidencia reproducible, digest, entorno, escenario de respuesta oculta y
      límites en [animal-write-mongo-validation.md](./animal-write-mongo-validation.md).
      Guía frontend central actualizada: ningún contrato nuevo, sin ajuste Flutter.
- [ ] Un nodo no prueba durabilidad/quorum multinodo, elecciones/failover,
      particiones o pérdida real de respuesta de red/UnknownTransactionCommitResult.
      La inyección se hace después de acknowledgement del driver, no en el servidor.
- [ ] Siguen pendientes muerte/reinicio de procesos, autorización operativa,
      recuperación general/legacy/callbacks posibles/reservas, S3 tardío,
      antecedentes retenidos, retención y activación. No habilitar aceptación.

Verificación adicional: `git diff --check` aprobado. La regresión ordinaria
mantiene el último resultado registrado de **54 suites y 490 pruebas** (subbloque
10), sin volver a ejecutarla porque no cambió código/pruebas. No se declara verde
la suite global: las ocho suites heredadas siguen como deuda separada. No hubo
AWS/S3, migraciones ni intervención sobre datos de aplicación, cambios IAM,
despliegues, commits o push. No se definieron vencimiento/cancelación ni se
convirtió evidencia local en permiso para recuperación productiva.

### Bloque 2: duodécimo subbloque, importador interno de antecedentes retenidos

Base `0c2a1ea` comprobada, rama correcta y árbol limpio antes de editar. Bloque
acotado al importador interno y su protocolo; NO captura posterior automática,
activación, publicación o aceptación de negocio.

- [x] OwnershipArchiveModule exporta OwnershipArchiveHistoryImporter. Inicio
      explícito por archivo destino/fuente, sin endpoint/job/arranque automático.
      Reserva drenada y dueño/versión/transferId exigidos en cada lote; nunca
      retira tokens, libera reservas ni deduce cancelación por un fallo.
- [x] MongoOwnershipArchiveHistory fija el predecesor efectivo inmediato:
      archivo READY vinculado al período CLOSED, destinatario/dueño y
      sourceTransferId del ACTIVE destino coincidentes. Rechaza períodos
      duplicados, fuentes ajenas/incompletas/no efectivas y predecesores posteriores
      sin sus propios antecedentes completos. READY solo no autoriza importar.
- [x] history opcional persiste fuente/hash/conteos/revisión/cursor/fase.
      Inicio y checkpoints transaccionales snapshot/primary/majority; página de
      hasta 100 entradas por ID, replay tras fallo parcial, CAS contra instancias
      concurrentes y conteos reales de entradas/archivos antes de completar.
- [x] RETAINED_RECORD separa antecedentes de recursos vigentes, incluida la ficha
      histórica. Identidad raíz estable y procedencia inmediata; payload original
      independiente, sin reanalizar IA, regenerar códigos o reiniciar acceptedAt/
      48 h. nameHistory conserva solo nombres. Documentos retenidos siguen
      importándose aunque el activo haya sido reemplazado/eliminado.
- [x] Manifiesto desde historicalKey/revisión verificada, nunca desde URL activa
      ni listado recursivo de S3. Verifica hashes/identidades/ámbito/procedencia,
      remapea fileBindings y conserva digest previo. copyBatch exige ese digest
      antes de copiar y verifica ambos destinos. Sin fallback al activo perdido.
- [x] Namespace retained-history con raíz estable y jerarquía original debajo;
      distingue revisiones y evita colisiones en devoluciones. Solo histórico y
      staging se escriben al copiar; final queda planificado, no activado. La
      ruta retenida se rechaza como fuente vigente. No borra objetos.
- [x] Sellado manual de versión >1 exige importación completa, conteos reales
      retenidos y una ficha vigente. Campos history/retained opcionales sin
      defaults/backfill, sin cambios de índices únicos/colecciones/dependencias.
      Lectores/preparadores compatibles deben desplegarse antes de usar el tipo nuevo.
- [x] Compatibilidad central actualizada en
      [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md):
      funcionalidades, contratos anterior/nuevo, ajustes, integración/errores y
      riesgos. Sin cambio HTTP/DTO/éxitos/errores ni ajuste Flutter nuevo; incluido
      PUT animal primitivo. No cambia retención/borrado del runtime médico activo.
- [ ] Se MANTIENE la guarda inicial/sin CLOSED de OwnershipArchiveCapture.
      Falta conectar importación a captura posterior con protocolo de referencias
      activadas y cierre/apertura de períodos. Hoy no existe un flujo que produzca
      las fuentes efectivas: las pruebas usan cadenas sintéticas, no traspasos reales.
- [ ] Siguen pendientes validación real del importador Mongo/S3, privacidad/IAM,
      coste/latencia por adjuntos y conteos, rollout, corte S3 completo, recuperación,
      retención/permisos históricos y limpieza segura. No habilitar aceptación.

Detalle del contrato interno y sus límites:
[ownership-archive-history.md](./ownership-archive-history.md).

Validación de esta etapa:

- `npm run build`: aprobado, repetido tras los ajustes finales de fuente/procedencia.
- ESLint mediante `npm exec -- eslint` de todos los TypeScript modificados/nuevos:
  aprobado. Se corrigieron tipado de mocks y estilo de pruebas; no se alteraron
  contratos exitosos para hacerlas pasar.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **57 suites y 541 pruebas aprobadas**, tres suites nuevas y 51 casos adicionales
  frente a las 54 suites/490 pruebas anteriores. Ejecución final completa aprobada.
- Casos: procedencia/identidad/hash, cadenas sintéticas A→B→C/devolución,
  antecedentes eliminados/reemplazados junto con versión vigente, nombres y
  acceptedAt/códigos preservados, deduplicación médica/raíces estables,
  claves de devolución sin sobrescritura, paginación 100/101, reinicio/replay,
  checkpoint incierto/concurrente, reserva/versión/escritores, fuente efectiva
  frente a mero READY, manifiestos incompletos y sellado denegado, digest histórico
  alterado y copia desde histórico aun sin original activo.
- `npm run test:integration:animal-writes:check`: aprobado (solo compilación).
  No se ejecutó otra vez el arnés Mongo del journal ni se presenta como prueba
  real del importador nuevo.
- `git diff --check`: aprobado. Jest falló inicialmente por caché EPERM del
  sandbox; la regresión citada se ejecutó fuera con autorización. Aviso SDK/Node
  heredado no bloqueante, sin cambio de runtime.
- Dobles de Mongo/S3/sesiones: no prueban rollback/mayoría/índices reales,
  carreras distribuidas, IAM ni retención física. Sin operaciones reales
  Mongo/S3/AWS, migraciones, cambios IAM, borrado de datos, despliegue, commit
  o push por el agente. Las ocho suites globales heredadas siguen como deuda
  separada; no se ejecutó ni se declara verde toda la suite global.

### Bloque 2: decimotercer subbloque, plan persistido de referencias

Base `ebf6fe1` confirmada con rama correcta, origin coincidente y árbol limpio.
Se separa el primer paso del trabajo de activación/cierre: no implementar un
cambio de ownerId aislado sin referencias finales, períodos y eventos conjuntos.

- [x] OwnershipArchiveReferencePlanner exportado por OwnershipArchiveModule,
      sin endpoint/job/ejecución de arranque. Prepara instrucciones sobre archivos
      READY completos y bajo la misma reserva drenada; no activa ni publica.
- [x] Plan por entrada sin duplicar payloads clínicos: hash de fuente/definición,
      modo vigente o RETAINED_READ_ONLY, ownerChange solo propuesto para ficha/
      documento vigente, bindings URL/KEY, histórico/revisión, staging/revisión,
      SHA-256 y destino final planificado. Conserva UUID/códigos, categorías,
      extracción, fechas/nameHistory y acceptedAt/48 h. No genera URLs firmadas.
- [x] Reconstruye bindings permitidos desde el recurso original y procedencia
      raíz. Deniega rutas arbitrarias/prototype, vínculos repetidos/faltantes,
      fuentes/archivos ajenos, hashes alterados, destinos incoherentes, archivos
      no verificados o revisiones/tamaños inválidos. Antecedentes no pasan a activos.
- [x] Hasta 100 planes por página, cursor/revisión persistidos, reanudación y
      manejo de página vacía final. Planes/cursor se confirman en la misma
      transacción snapshot/primary/majority, con CAS del progreso y hash fuente.
      Workers atrasados no avanzan ni cuentan dos veces; reintento de commit
      incierto relee progreso sin inferir rollback.
- [x] Inicio/página verifican período ACTIVE y escriben un fence en el control
      del mismo dueño/versión/transferId, sin escritores. Campo opcional
      archiveReferencePlanRevision; no retira tokens/ventanas/reserva ni declara
      liveness. Finalización exige conteos reales de entradas/planes/archivos,
      unión de archivos referenciados, una ficha vigente y antecedentes completos.
- [x] Campos referencePlan opcionales en cabecera/entradas, sin default/backfill,
      colección/índice/TTL nuevo. Los hashes originales de snapshot/manifiesto no
      incorporan esta metadata posterior; el importador anterior sigue compatible.
- [x] Guía frontend central actualizada con funcionalidades, contratos anterior/
      nuevo, ajustes, integración/errores y compatibilidad/riesgos. Sin cambios
      HTTP/DTO/éxitos/errores, incluido PUT animal primitivo; sin ajuste Flutter nuevo.
- [ ] PLANNED solo es un plan: NO copia finales, modifica referencias activas,
      cambia dueño, publica, cierra/abre períodos, libera reserva o crea eventos.
      Captura automática conserva su guarda inicial/sin CLOSED. Transferencia
      completa sigue deshabilitada; vencimiento y cancelación siguen pendientes.
- [ ] Materialización final sin sobrescrituras y reconciliación de efectos S3
      tardíos; registro de medios transferidos; commit atómico de referencias/
      propiedad/períodos/auditoría/notificaciones y conexión con captura posterior.
      Retención/permisos/recuperación y validación real antes de habilitar aceptación.

Detalle: [ownership-archive-reference-plan.md](./ownership-archive-reference-plan.md).

Validación:

- `npm run build`: aprobado, repetido tras los ajustes finales del protocolo.
- ESLint mediante `npm exec -- eslint` de todos los TypeScript nuevos/modificados:
  aprobado. `git diff --check`: aprobado.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **60 suites y 593 pruebas aprobadas**, tres suites nuevas/52 pruebas adicionales
  frente a 57 suites/541 de `ebf6fe1`.
- Casos nuevos: conservación clínica/códigos/nombres/fechas, KEY/URL, cadena
  sintética A→B→C/devolución con antecedente read-only y sin colisión de destino,
  manifiesto/hash/revisión, rutas prototype/ajenas/incompletas, páginas 100/101,
  reinicio/competidores/commit de respuesta oculta en doble de aplicación,
  fence/estado/período, checkpoint obsoleto, error de una entrada sin commit
  simulado, conteos/archivos huérfanos/antecedentes ausentes, exports/campos
  opcionales/sin TTL y consultas primario/mayoría. No son pruebas reales de Mongo.
- `npm run test:integration:animal-writes:check`: aprobado, solo compilación;
  no se volvió a ejecutar el arnés de journal ni se atribuye al plan nuevo.
- Primer test detectó fixture de adjunto incompleto, corregido sin cambiar el
  contrato. Jest volvió a fallar por EPERM de caché en sandbox; ejecución final
  fuera del sandbox autorizada. Aviso SDK/Node heredado no bloqueante.
- Sin operaciones reales Mongo/S3/AWS, migraciones, cambios IAM, borrado de datos,
  despliegues, commits o push. Dobles no prueban rollback/mayoría/índices reales,
  exclusión distribuida o retención. Ocho suites globales heredadas como deuda
  separada; no se ejecutó ni se declara verde toda la suite global.

### Bloque 2: decimocuarto subbloque, materialización final protegida

Base `789e4ac` confirmada con origin/rama coincidentes y árbol limpio. Servicio
interno explícito, sin endpoint/arranque/worker automático ni ejecución real.

- [x] OwnershipArchiveMaterializer exportado; start exige READY/PLANNED completo,
      período ACTIVE y control de dueño/versión/transferId sin activeWrites.
      No adopta protocolos diferentes ni limpia tokens legacy/MAY_RUN por edad/error.
- [x] Intenciones durables por archivo antes de S3, con identidad/hash de
      preparación/manifiesto/plan, revisión y digest de staging y final fijos.
      No vuelve a fijar fuentes/cambia destinos al reintentar. Campos opcionales
      materialization y archiveMaterializationRevision sin default/backfill,
      colección/índice/TTL nuevo; snapshots/planes anteriores conservan hashes.
- [x] Lotes de cinco archivos por defecto, 1–20; leases técnicos de cinco minutos.
      Claim/confirmación/liberación/cierre en transacciones snapshot/primary/majority
      con fence del mismo control. Una adquisición incierta no ejecuta S3;
      confirmación solo con token vigente, sin dar por terminada una copia remota
      por perder su lease. No mantiene transacción abierta durante S3.
- [x] CopyObject con condición de destino ausente, ETag/VersionId de staging,
      metadata de intención y SHA-256/tamaño verificados por stream antes/después.
      Preserva MIME/cabeceras técnicas observadas; MIME ausente deniega. No hereda
      tags temporales. HEAD denegado no significa ausencia; ETag no es digest.
- [x] Reintentos reconcilian solo finales de la misma identidad/digest; no basta
      contenido igual. Respuesta perdida y finalización tardía no llevan a
      sobrescribir/borrar. Otro objeto, incluidas devoluciones, queda intacto con
      conflicto interno. No elige un nombre alternativo ni muta el plan en silencio.
- [x] Cierre con conteo exacto y resultados del mismo protocolo/preparación;
      expediente sin archivos completa sin S3. MATERIALIZED es evidencia registrada,
      NO ausencia de efectos posteriores, activación, publicación, cambio de
      propietario, cierre/apertura de períodos o permiso para liberar reservas.
- [x] Guía central frontend actualizada: funcionalidades, contratos anterior/nuevo,
      ajustes, integración/errores y compatibilidad/riesgos. Ningún HTTP/DTO/éxito/
      error cambia, incluido PUT animal primitivo; sin ajustes Flutter nuevos.
      No cambia clínica/códigos/categorías/acceptedAt/48 h/nameHistory (nombres).
- [ ] Resolución de colisiones de retorno pendiente: este bloque detecta/protege,
      pero no completa una devolución con final ocupado. No habilitar aceptación.
- [ ] Registro de medios transferidos, commit conjunto de referencias/propiedad/
      períodos/auditoría/notificaciones, revalidación final/corte S3 y captura posterior.
      Guarda inicial se conserva. También faltan recuperación, permisos/retención,
      costes/índices/leases, privacidad/IAM/lifecycle y verificación real.

Detalle: [ownership-archive-materialization.md](./ownership-archive-materialization.md).

Validación:

- `npm run build`: aprobado. ESLint de todos los TypeScript nuevos/modificados
  y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **64 suites y 641 pruebas aprobadas**, cuatro suites nuevas/48 casos frente a
  60 suites/593 de `789e4ac`.
- Casos: intenciones/metadata/identidad/revisión, source/destino fijos, versionado
  y sin versión, retorno con objeto previo de mismos bytes, competidor entre HEAD
  y COPY, dos copias condicionales, digest corrupto del mismo tamaño, S3 403/fuente
  ausente/cambiada/MIME ausente, confirmación perdida/copia tardía, lease obsoleto,
  claim de resultado incierto sin S3, error original conservado, fence/período/
  plan/cierre, manifiesto incompleto/vacío y campos opcionales/sin TTL.
- `npm run test:integration:animal-writes:check`: aprobado, solo compilación del
  arnés existente. No se volvió a ejecutar integración Mongo del journal ni se
  atribuye esa evidencia al nuevo protocolo.
- Jest falló inicialmente por caché EPERM en sandbox y tipado de una expectativa;
  corregido el tipado y ejecutada la regresión final fuera con autorización.
  Aviso SDK/Node heredado no bloqueante, sin cambio de runtime.
- Dobles Mongo/S3/sesiones: no prueban rollback, majority, índices, concurrencia
  distribuida o garantías del bucket reales. Contraste documental/SDK no reemplaza
  validación S3/IAM/versionado reales. No hubo llamadas reales Mongo/S3/AWS,
  migraciones, borrados, cambios IAM, despliegues, commits o push. Ocho suites
  globales heredadas como deuda separada, no se ejecutó ni se declara verde toda
  la suite global. Vencimiento/cancelación siguen pendientes sin reglas nuevas.

### Bloque 2: decimoquinto subbloque, destinos generacionales explícitos

Base comprobada: `7dafada` (`feat(animal-transfers): add guarded archive final
materialization`), HEAD y referencia origin coincidentes en
`codex/animal-transfer-planning`; árbol limpio al comenzar. No se hizo fetch,
commit, push, despliegue, migración o intervención sobre datos reales.

- [x] `startGenerational` elige un protocolo interno distinto antes de emitir
      materialización. Inicio anterior conserva V1/hashes/destinos. Cabecera bajo
      fence transaccional/período ACTIVE/reserva drenada; reintento incompatible
      denegado incluso sin claims. No se transforma una intención PENDING tras
      error/antigüedad: puede tener copia remota tardía.
- [x] Destinos deterministas por archivo/preparación, elegidos para todos sus
      archivos sin sondear colisiones ni generar sufijos al fallar. Preserva plan,
      payload/manifiesto y hashes anteriores; intención fija guarda destino efectivo.
      Documentos/diario/antecedentes conservan jerarquía y nombre/extensión.
      Foto conserva formato numérico con patrón reservado; longitud UTF-8 acotada,
      sin aplanar/truncar silenciosamente generaciones heredadas.
- [x] Reutiliza copia condicional/metadata/revisión/SHA-256 y leases técnicos.
      Puede copiar junto a un final original ocupado sin tocarlo; otro objeto en
      la ruta generacional sigue siendo conflicto incluso con bytes iguales.
      Cierre exige protocolo elegido. Resolvedor interno devuelve evidencia
      final VERIFIED/MATERIALIZED coherente, no aplica plannedFinalKey a ciegas.
- [x] Protección de funcionalidad existente: emisión, confirmación sin/con ticket
      (incluso URL actual), inspección/captura y migración legacy rechazan namespace
      generacional. Evita que el fallback legacy active una foto preparada.
      PATCH denegado no actualiza referencia ni borra foto anterior. No registrar
      tickets ordinarios para sortearlo: falta registro transferido/publicación.
- [x] Contrato central frontend actualizado: funciones, ajustes, anterior/nuevo,
      integración/409/400/500/502 y riesgos de legacy excepcional/rollout mixto.
      Sin cambios de DTO/éxitos/rutas, incluido PUT animal primitivo; sí se deniegan
      las URLs reservadas. Sin cambios clínicos/categorías/códigos/acceptedAt/48 h
      ni nameHistory (nombres), reglas de vencimiento o cancelación.
- [ ] No recupera V1 ya iniciado con destino ocupado ni autoriza reemplazar
      cabeceras/reservas. Requiere protocolo de evidencia/recuperación separado.
- [ ] No registro transferido, activación, cambio de dueño, cierre/apertura de
      períodos, liberación de reserva, eventos/notificaciones o autorización de
      históricos. Captura automática conserva guarda inicial. Falta revalidación
      final/corte S3, retención/IAM/lifecycle/limpieza y ensayos reales. Las cadenas
      largas pueden alcanzar el límite de clave; canonicalización versionada pendiente.

Detalle: [ownership-archive-generations.md](./ownership-archive-generations.md).

Validación:

- `npm run build`: aprobado. ESLint de todos los TypeScript nuevos/modificados
  y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **65 suites y 708 pruebas aprobadas**, una suite adicional y 67 casos respecto
  de las 64 suites/641 pruebas de `7dafada`. Pruebas Mongo/S3 previas de
  materialización ejecutadas con ambos protocolos.
- Casos: identidad/generación fija, formato de foto/guardas, jerarquía médica y
  de diario/antecedentes, retorno sintético/rutas sucesivas, límite UTF-8,
  retarget/protocolo incompatibles, resolución solo de evidencia coherente,
  destino original ocupado intacto, destino generacional ajeno, copias concurrentes,
  respuestas perdidas/tardías, lease/fence/confirmación/cierre y rechazo de
  activación/migración legacy sin ticket o con ticket ordinario. PATCH denegado
  conserva foto/referencia anteriores. Sin cambios a los éxitos HTTP previos.
- `npm run test:integration:animal-writes:check`: compilación aprobada, no una
  ejecución de integración. No se ejecutó de nuevo el arnés real del journal.
- Jest encontró EPERM de caché en sandbox; repetido fuera con autorización.
  ESLint señaló expectativas con métodos no ligados; corregidas y validación
  final aprobada. Aviso SDK/Node heredado no bloqueante, runtime sin cambio.
- Dobles de modelos/sesiones/SDK: no demuestran transacciones/índices/majority,
  exclusión distribuida, bucket/IAM/lifecycle o efectos tardíos reales. Sin Mongo,
  S3 o AWS reales, migraciones, borrados, despliegues, commits o push. Ocho suites
  globales heredadas continúan como deuda separada; no se ejecutó ni se afirma
  verde toda la suite global. Vencimiento/cancelación siguen sin reglas nuevas.

### Bloque 2: decimosexto subbloque, registro separado de medios transferidos

Base comprobada: `5bcc64d`, rama `codex/animal-transfer-planning`, referencia
origin coincidente y árbol limpio. Alcance por archivo, sin activación, cambio
de dueño, consulta histórica o ejecución sobre datos reales.

- [x] OwnershipArchiveModule exporta OwnershipArchiveMediaRegistrar.registerFile
      y registra MongoOwnershipArchiveMediaRegistration. Entrada únicamente UUID
      de expediente/hash canónico de archivo; sin aceptar keys/revisiones/owner
      desde el llamador. No endpoint, worker, cron o barrido al arrancar.
- [x] Exige READY/PLANNED y materialización GENERATIONAL_V1 MATERIALIZED;
      archivo/intención/resultados VERIFIED coherentes y sin lease residual.
      Reconstruye destino efectivo desde el plan/manifiesto; exige plan persistido
      ligado al contentHash. No confunde plannedFinalKey con el final copiado.
- [x] Colección NUEVA animal_transferred_media, protocolo/identidad y hashes
      inmutables por archivo; key, revisión/digest, animal/remitente/destinatario,
      período/versión/transferencia y procedencia retenida raíz/inmediata.
      PREPARED es el único estado, sin default, fecha efectiva inventada o TTL.
      Remitente identifica al custodio inmediato, no al autor clínico original.
      Proyección técnica permitida, sin duplicar payload clínico/URLs firmadas,
      tickets de carga, capacidades o errores crudos.
- [x] Insert/fence conjuntos en transacción snapshot/primary/majority. Reutiliza
      archiveMaterializationRevision del MISMO control: período ACTIVE y reserva
      del dueño/versión/transferId, sin activeWrites. No modifica ventanas/tokens/
      reserva, cabecera, manifiesto, planes, Animal/diario/documentos o períodos.
- [x] Repetir bajo reserva válida compara evidencia completa, no solo su hash.
      Respuesta de commit perdida se reconcilia con la misma identidad. Sin
      upsert/reemplazo/adopción: otra key/identidad/revisión/estado falla cerrado.
      Índices únicos id/key/(archiveId,fileId) declarados, sin reciclaje/backfill.
- [x] Separación verificada: registrar foto/adjunto NO habilita confirmación,
      emisión PUT, migración legacy o inspección/captura por protocolos ordinarios.
      Guardas del subbloque 15 intactas; no se insertan tickets en animal_media_uploads.
      V1 anterior no se registra/convierte; captura inicial/sin CLOSED se conserva.
- [x] Documentación central frontend actualizada: funciones afectadas, ajustes,
      contrato anterior/nuevo, integración/errores y compatibilidad/riesgos.
      Sin cambios HTTP/DTO/éxitos/errores públicos, incluido PUT animal primitivo.
      Nuevo modelo puede exigir colección/índices/permisos al iniciar Mongoose
      según autoCreate/autoIndex; declaración no equivale a verificación real.
      Sin cambios médicos/BDA/clínicos/códigos/acceptedAt/48 h/nameHistory.
- [ ] Registro solo por archivo, sin cursor ni fase global: NO comprueba por sí
      solo el manifiesto completo, revalida S3, prueba fin de efectos tardíos o
      autoriza publicar. Faltan revalidación completa/final y corte estable, commit
      conjunto, publicación/retención/permisos y captura posterior.
- [ ] Antes de usarlo: verificar índices/transacciones reales, presupuesto de
      consultas por archivo y búsqueda de plan/bindings, tamaños de planes,
      permisos/latencia/coste. Integrar llamador autorizado antes de intervenir.

Detalle: [ownership-archive-media-registration.md](./ownership-archive-media-registration.md).

Validación:

- `npm run build`: aprobado. ESLint de todos los TypeScript nuevos/modificados
  y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **68 suites y 764 pruebas aprobadas**, tres suites nuevas/56 casos respecto
  de las 65 suites/708 pruebas de `5bcc64d`.
- Casos: foto/diario/medicina/retención, versión S3 presente/ausente/malformada,
  identidad/hashes/procedencia/metadata permitida, estados/leases/plan alterados,
  V1 excluido, scope/fence/período/queries, replay sin duplicados, snapshot
  obsoleto/competidor de control, respuesta de commit perdida, colisión/índice
  simulado, evidencia distinta no reemplazada e índices declarados/sin TTL.
  Registrar foto/adjunto conserva denegación de protocolos ordinarios y no invoca S3.
- `npm run test:integration:animal-writes:check`: compilación aprobada, NO nueva
  ejecución del arnés real de journal ni prueba de este registro contra Mongo.
- Primera pasada: tipado autorreferente del doble de query y caché EPERM de Jest;
  corregido el doble y repetido fuera del sandbox con autorización. Validación
  final aprobada. Aviso SDK/Node heredado no bloqueante, runtime sin cambio.
- Modelos/sesiones/doble optimista: no prueban rollback/majority/exclusión/índices
  Mongo reales, IAM/lifecycle/bucket o efectos remotos. No se arrancó AppModule
  ni realizaron operaciones reales Mongo/S3/AWS, migraciones, creación de índices
  reales, borrados, cambios IAM, despliegues, commits o push. Ocho suites globales
  heredadas continúan como deuda separada; no se ejecutó ni se afirma verde toda
  la suite global. Cancelación/vencimiento siguen pendientes sin reglas nuevas.

### Bloque 2: decimoséptimo subbloque, revalidación paginada de metadatos

Base comprobada: `d731350`, rama `codex/animal-transfer-planning`, referencia
origin coincidente y árbol limpio. Primer tramo de revalidación del conjunto:
solo metadatos Mongo; no verificación S3, commit o activación.

- [x] OwnershipArchiveMetadataRevalidator exportado con start(runId,archiveId)
      y nextPage(runId,limit=20), 1–100. Corrida explícita, sin endpoint, worker
      o ejecución automática. No inventa un run nuevo tras errores.
- [x] Colección animal_archive_metadata_revalidations: id único, índice
      (archiveId,id), protocolo/definición, fase/revisión, revisión del control y
      hash de reserva, cursores/conteos/digests/tiempos. Sin TTL/defaults/backfill.
      No duplica payloads clínicos/URLs/errores ni crea permisos de publicación.
- [x] ENTRIES reconstruye snapshots/hash y planes completos, con todos sus
      bindings/manifiestos/procedencia. FILES recorre TODO el manifiesto,
      comprueba referencias y exactamente un PREPARED idéntico por archivo con
      destino efectivo/revisión/digest. Cierre con conteos exactos, una ficha,
      cobertura de archivos y antecedentes completos. No omite entradas sin objetos.
- [x] Cursor, conteos/digests deterministas y fence se confirman en transacciones
      snapshot/primary/majority cortas. READY/PLANNED y GENERATIONAL_V1 MATERIALIZED,
      período ACTIVE, dueño/versión/transferId y cero escritores exigidos.
      No actualiza cabecera, snapshot/plan/manifiesto/registro PREPARED, Animal,
      diario/documento, períodos, reserva, ventanas, tokens o eventos.
- [x] Inicio fija archiveMaterializationRevision del MISMO control y hash de
      transferId/lockedAt; páginas hacen CAS de control y corrida. Otro registro,
      materialización u otra corrida que avance ese contador la vuelve obsoleta
      y una llamada posterior falla, incluso con METADATA_OBSERVED. No refija ni
      reinicia. Conteo no se duplica tras respuesta perdida/reintento concurrente.
- [x] Guardas de medios/captura inicial se conservan. V1 anterior no se convierte.
      Fechas solo técnicas; no vencimiento/cancelación, liveness o fecha efectiva.
      Contrato central frontend actualizado (funciones, ajustes, anterior/nuevo,
      errores y riesgos): mismos HTTP/DTO/cuerpos/URLs/éxitos/errores, incluido
      PUT animal primitivo; ningún cambio clínico/BDA/códigos/acceptedAt/48 h/nameHistory.
- [ ] METADATA_OBSERVED es observación del archivo preparado, NO bytes S3 actuales,
      corte estable o permiso de commit. No relee todo al cierre; presupone
      inmutabilidad y fences de sus protocolos. Cambios administrativos fuera
      del protocolo y ABA de reservas idénticas no quedan resueltos: contador no
      es epoch universal de TODOS los escritores. Tampoco revalida expediente
      activo actual. No consumir una fase/DTO cacheados como autorización.
- [ ] Faltan observación S3 de solo lectura ligada al recorrido y el protocolo
      de corte/consumo/commit conjunto frente a copias/escritores tardíos.
      Luego publicación, retención/permisos/históricos, captura posterior y
      recuperación. No liberar reservas ni habilitar aceptación por esta evidencia.
- [ ] Verificar creación real de colección/índices, autoCreate/autoIndex/permisos,
      transacciones/majority y coste de reconstrucción/scans/conteos. Páginas
      acotan recursos, no bytes/adjuntos de una entrada. No se arrancó AppModule.

Detalle: [ownership-archive-metadata-revalidation.md](./ownership-archive-metadata-revalidation.md).

Validación:

- `npm run build`: aprobado. ESLint de TODOS los TypeScript nuevos/modificados
  y `git diff --check`: aprobados.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **71 suites y 820 pruebas aprobadas**, tres suites nuevas/56 casos frente a
  las 68 suites/764 de `d731350`.
- Casos: definición/IDs/progreso/fases inválidas, reconstrucción/corrupción de
  payload/plan/manifiesto/evidencia, límites y cursores, páginas llenas/vacías,
  digests independientes del límite, manifiesto sin archivos, retención,
  referencia o registro ausente/duplicado/extra, pérdida de reserva/versión/
  período/escritores, revisión/reserva obsoletas, dos corridas/páginas concurrentes,
  fallo CAS sin incremento parcial, respuesta perdida de inicio/página, estado
  terminal obsoleto y contador anterior ausente, wiring/estados/índices/sin TTL.
- `npm run test:integration:animal-writes:check`: compilación aprobada; no se
  ejecutó de nuevo el arnés real del journal ni se atribuye su evidencia al bloque.
- Primer intento: caché Jest EPERM; repetido fuera con autorización. Corregidos
  tipado/estilo y enlace de sesión del doble de pruebas. Resultados finales
  completos aprobados. Aviso SDK/Node heredado no bloqueante, runtime sin cambio.
- Dobles de modelos/sesiones/snapshots: no prueban Mongo real, rollback/mayoría/
  índices o exclusión distribuida. Sin llamadas S3/AWS/Mongo reales, arranque de
  AppModule, creación de índices reales, migraciones, borrados, cambios IAM,
  despliegues, commits o push. Ocho suites globales heredadas siguen como deuda
  separada; no se ejecutó ni se declara verde toda la suite global. Reglas de
  vencimiento/cancelación siguen abiertas sin valores nuevos.

### Bloque 2: decimoctavo subbloque, observación S3 de solo lectura

Base comprobada: `12d0390`, rama codex/animal-transfer-planning, HEAD/referencia
origin coincidentes y árbol limpio. Sin commits/push del agente.

- [x] OwnershipArchiveS3Observer exportado: start(runId) y observeBatch(runId,
      limit=5), 1–20. Inicio explícito sobre METADATA_OBSERVED vigente; sin
      endpoint, worker, cron o arranque automático. No crea/reset otra corrida.
- [x] s3Observation opcional ARCHIVE_S3_OBSERVATION_V1 sobre la corrida existente:
      hash de metadatos, fase, revisión, cursor/conteo, digests y tiempos técnicos.
      Sin default/backfill, colección/índice/TTL nuevos, payload clínico/URLs/keys
      o errores duplicados. Identidad/digests Mongo anteriores se conservan.
- [x] Página de manifiesto/registro leída en transacción corta; después HEAD
      ACTUAL/GET con ETag/VersionId fijados/HEAD ACTUAL por archivo, verificando
      también headers GET, identidad, tamaño y SHA-256 en streaming. Adaptador
      solo HeadObject/GetObject: no copia/repara/crea/borra/lista/adopta revisiones
      ni usa source/staging como fallback. 403 no se considera ausencia.
- [x] Tras TODAS las lecturas: nueva transacción que relee página/registros,
      valida período/reserva/dueño/versión/sin escritores y hace CAS de corrida
      y MISMO archiveMaterializationRevision juntos. Sin transacción durante S3.
      Respuesta de página incierta impide GET; checkpoint tardío/competidor falla.
      Lecturas concurrentes pueden repetirse, no hay lease innecesario de lectura.
- [x] Digest/cantidad de manifiesto deben coincidir exactamente con FILES al
      cerrar, más conteos Mongo. Página llena requiere otra vacía; cero archivos
      no inventa lecturas. Falla parcial no registra página; respuesta perdida de
      checkpoint confirmado conserva avance sin duplicación. Terminal replay no
      reobserva S3. Nuevo escaneo requiere otra corrida explícita, no reset oculto.
- [x] Contrato central frontend actualizado: funciones, ajustes, anterior/nuevo,
      integración/errores y riesgos. Mismos HTTP/DTO/URLs/cuerpos/éxitos/errores,
      incluido PUT animal primitivo. Guardas generacionales/captura inicial y
      recuperación intactas; sin cambios clínicos/IA/BDA/códigos/acceptedAt/48 h,
      nameHistory (nombres) o reglas pendientes de cancelación/vencimiento.
- [ ] S3_OBSERVED NO es corte estable, simultaneidad, disponibilidad futura,
      fin de efectos remotos o permiso de consumo/commit/publicación. Cambios
      después del último HEAD son posibles y están incluidos en los tests.
      No revalida expediente activo ni resuelve ABA/escrituras administrativas.
- [ ] Falta auditar mutadores de reserva/control y ligar identidad monotónica e
      invalidación de evidencia a liberación/readquisición, antes del consumo/
      commit conjunto. Ese epoch tampoco probaría fin de efectos S3. Mantener
      aceptación/publicación/captura posterior y acceso histórico pendientes.
- [ ] Medir bytes/latencia/coste y validar permisos/versionado/lifecycle/privacidad
      y topología real. Páginas acotan objetos, no bytes/duración. No cambios IAM.

Detalle: [ownership-archive-s3-observation.md](./ownership-archive-s3-observation.md).

Validación:

- `npm run build`: aprobado. ESLint de TODOS los TypeScript nuevos/modificados
  y `git diff --check`: aprobados. Formato de TypeScript revisado con Prettier.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **75 suites y 889 pruebas aprobadas**, cuatro suites nuevas/69 casos frente a
  las 71 suites/820 pruebas de `12d0390`.
- Casos: páginas llenas/vacías/manifiesto vacío, digests/conteos/identidad/revisión
  y recibos alterados, límites/UUID, lectura fallida sin checkpoint parcial,
  ausencia/403/red/stream corrupto, objeto ajeno con mismos bytes, versión
  histórica superviviente pero actual distinta, cambios durante/después del GET
  y después del último HEAD, reintento sin reparar, lecturas concurrentes,
  corrida/control/reserva/dueño/versión/período/escritores obsoletos, competidor
  durante reintento transaccional, fallo CAS sin incremento parcial, respuesta
  perdida de inicio/checkpoint, terminal obsoleto y replay sin nuevo escaneo.
- `npm run test:integration:animal-writes:check`: compilación aprobada, NO nueva
  ejecución del arnés real del journal ni evidencia real de este bloque.
- Primera pasada: caché Jest EPERM; repetida fuera del sandbox con autorización.
  Corregido lint de generador del doble S3. Regresión final completa aprobada.
  Aviso SDK/Node heredado no bloqueante, runtime sin cambios.
- Dobles de modelos/sesiones/snapshots y cliente S3: no prueban rollback/mayoría/
  índices/exclusión Mongo reales, bucket/IAM/versionado/lifecycle o fallos de red
  reales. Sin operaciones reales Mongo/S3/AWS, arranque de AppModule, migraciones,
  índices reales, borrados, cambios IAM, despliegues, commits o push. Ocho suites
  globales heredadas siguen como deuda separada; no se ejecutó ni se declara
  verde toda la suite global. Cancelación/vencimiento continúan sin definir.

### Bloque 2: decimonoveno subbloque, identidad monotónica de reserva

Base `f09632c` comprobada, rama codex/animal-transfer-planning y árbol limpio.
No commits/push del agente. Implementación técnica, no transferencia habilitada.

- [x] Auditoría de todos los mutadores de transferLock en src: adquisición y
      liberación del repositorio de propiedad, inicio/finalización/detención de
      migración. Los cinco incrementan reservationEpoch en la MISMA escritura
      que cambia la reserva. Inicialización no lo resetea; tokens/journal/ventanas
      no cambian reservas y mantienen sus protocolos/exclusiones.
- [x] Campo opcional en control, corrida de metadatos y trabajo de migración,
      sin default/backfill, índice/colección/TTL nuevos. Ausente distinto de cero;
      primer incremento a 1, enteros seguros y agotamiento denegado sin overflow.
- [x] Adquisición exige epoch observado exacto; liberación exige identidad
      adquirida, no solo transferId. Omitir epoch solo compara campo AUSENTE.
      Boolean/mayoría conservados; adquisición incierta no se adopta al repetir.
      Preflight de captura nuevo conserva su epoch y nunca libera una reserva
      posterior, aunque repita transferId/hora; error original preservado.
- [x] Inicio de migración persiste el nuevo epoch junto a reserva/trabajo.
      Páginas comparan trabajo/control; COMPLETED/STOPPED liberan e incrementan
      en su transacción. Trabajos antiguos sin epoch solo coinciden con control
      también sin campo. Terminal replay no toca reservas posteriores.
- [x] Corridas nuevas fijan epoch positivo y reservationHash lo liga. Páginas,
      inicio/replay terminal, extensión S3 y CAS del control lo comparan además
      de revisión de pipeline. Liberación/readquisición idéntica invalida Mongo
      y S3; checkpoint y transición compiten por el mismo documento. Hash S3 liga
      epoch/reservationHash. GET tardío puede acabar, pero no confirmar otra reserva.
- [x] Corridas antiguas sin epoch conservadas como datos, sin reanudación/adopción/
      retrofit. Reserva legacy no permite iniciar una corrida nueva. No liberar
      y readquirir para sortear la guarda: exige otro protocolo operativo/evidencia.
- [x] Contrato central frontend actualizado: funciones, ajustes, anterior/nuevo,
      integración/errores y riesgos. Mismos endpoints/DTO/URLs/cuerpos/éxitos/
      errores públicos, incluido PUT animal primitivo. Sin cambios clínicos/IA/
      BDA/códigos/categorías/acceptedAt/48 h/nameHistory (nombres). Vencimiento y
      cancelación siguen pendientes, sin reglas nuevas.
- [ ] No es epoch universal de contenido/escritores, corte S3 estable, fin remoto,
      liveness o permiso de consumo/commit. Cabeceras/copia/antecedentes/planes/
      materialización/registro NO están todos ligados a epoch persistido todavía.
      Una nueva corrida solo revalida el archivo preparado, no su actualidad
      frente al expediente activo después de intervenir. Mantener guardas.
- [ ] Requiere TODOS los mutadores desplegados/drenaje de versiones anteriores.
      No protege borrado/recreación del control, restauraciones o escrituras
      administrativas directas. No se ejecutó rollout ni intervención real.

Detalle: [animal-reservation-epoch.md](./animal-reservation-epoch.md).

Validación:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **76 suites y 915 pruebas aprobadas**, una suite nueva/21 casos y cinco casos
  adicionales en suites existentes, frente a 75 suites/889 de `f09632c`.
- Casos: ausencia/cero/valores corruptos/agotamiento, CAS concurrente y repetición
  no adoptada, incremento en ambas transiciones, liberación atrasada, ABA con
  mismo ID/hora y contador de pipeline intacto; evidencia parcial/terminal obsoleta,
  checkpoint frente a liberación en ambos órdenes, corrida nueva explícita,
  exclusión de corridas/reservas previas, preflight que conserva reserva posterior,
  creación/checkpoint/detención de migración ligados al epoch y schemas sin default/TTL.
- `npm run build` y `npm run test:integration:animal-writes:check`: aprobados.
  El segundo SOLO compila; no se ejecutó de nuevo el arnés Mongo real del journal.
- ESLint de todos los TypeScript nuevos/modificados y `git diff --check`:
  aprobados. Corregida una expectativa con método no ligado en el test de captura.
- Primer intento Jest: caché EPERM; repetido fuera del sandbox con autorización.
  Ajustadas expectativas anteriores de filtros y tipado de inspección de schemas
  del test nuevo. Regresión final completa aprobada, sin alterar éxitos HTTP.
  Aviso SDK/Node heredado no bloqueante, runtime sin cambios.
- Modelos/sesiones/snapshots simulados: no prueban Mongo real, rollback/mayoría/
  índices/exclusión distribuida. Sin llamadas reales Mongo/S3/AWS, arranque de
  AppModule, migraciones, índices reales, borrados, cambios IAM, despliegues,
  commits o push. Ocho suites globales heredadas siguen como deuda separada;
  no se ejecutó ni se declara verde toda la suite global.

### Bloque 2: vigésimo subbloque, vínculo inmutable de preparación y reserva

Base `e54fba9` comprobada, rama codex/animal-transfer-planning y árbol limpio.
2026-10-26. Sin commits/push del agente ni ejecución real de infraestructura.

- [x] NUEVAS cabeceras guardan reservation: ARCHIVE_RESERVATION_V1, epoch positivo
      adquirido y bindingHash ligado al definitionHash original. Allowlist de los
      siete campos originales; hashes de definición/snapshot/manifiesto/planes/
      intenciones y destinos S3 no cambian ni se refijan. Metadatos nuevos ligan
      reservation en SU definición de corrida, sin convertir las previas.
- [x] begin(definition,captureLiveDossier=false,reservationEpoch) exige al ejecutar
      el epoch explícito adquirido. Firma opcional no significa fallback al control
      actual. Capture lo pasa desde preflight; creación/fence del mismo control
      comparten transacción snapshot/primary/majority. La carrera tras el último
      check de preflight queda cercada; creación repetida no retroadapta cabeceras.
- [x] Repositorio base: create/append/checkpointCapture/seal/claimFile/completeFile/
      releaseFile/markReadyIfComplete releen cabecera y cercan la MISMA reserva
      original/período ACTIVE/dueño/versión/sin escritores en transacción corta.
      Campo archivePreparationRevision opcional, CAS/límite de entero seguro;
      sin default/backfill, índice/colección/TTL nuevos. Ninguna transacción en S3.
- [x] Inicio/checkpoint de antecedentes del DESTINO usan ese fence. Planes,
      materialización (inicio/claim/confirmación/release/cierre) y registro PREPARED
      comparan el epoch de cabecera en sus escrituras del control existentes.
      El predecesor efectivo CLOSED permanece como fuente de solo lectura;
      no se le asigna reserva activa. No conversión V1 o generación tras error.
- [x] Observaciones Mongo/S3 exigen que el epoch actual sea el ORIGINAL de
      cabecera. Otra corrida explícita tampoco adopta un archivo de otra reserva.
      Cabeceras anteriores sin vínculo permanecen legibles como datos, pero no
      se reanudan/modifican/copían/materializan/registran/revalidan. No migración
      automática, reetiquetado, cambio de ID/hash o liberación para sortear guardas.
- [x] Claim incierto no inicia S3. Resultado S3 tardío no confirma ni libera lease
      bajo otra reserva, aun con mismo ID/hora. Un release fallido conserva error
      original y puede dejar trabajo registrado; no prueba fin remoto ni permite
      recuperar legacy/MAY_RUN por tiempo/error. No se añaden recuperadores.
- [x] Contrato frontend central actualizado: funciones afectadas, ajustes,
      anterior/nuevo, integración/errores y compatibilidad/riesgos. Mismos HTTP/
      DTO/URLs/cuerpos/éxitos/errores públicos, incluido PUT animal primitivo.
      Guardas generacionales/captura inicial intactas, sin cambios clínicos/IA/
      BDA/códigos/categorías/acceptedAt/48 h/nameHistory (nombres) o reglas abiertas
      de vencimiento/cancelación. Sin endpoint/job/arranque automático nuevo.
- [ ] Vínculo continuo NO es epoch universal de contenido, corte S3 estable,
      actualidad del expediente activo fuera del protocolo, fin remoto, liveness
      o permiso de consumo/publicación. El hash no es firma ni autorización del
      actor; sigue pendiente el futuro llamador operativo autorizado.
- [ ] Actualizar TODOS los callers de begin y réplicas/mutadores, drenar versiones
      viejas y validar índices/transacciones/majority/IAM/privacidad/lifecycle/
      retención y coste/latencia reales. No protege administración directa,
      borrado/recreación de controles/cabeceras o restauraciones fuera de protocolo.

Detalle: [ownership-archive-reservation-binding.md](./ownership-archive-reservation-binding.md).

Validación:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **78 suites y 978 pruebas aprobadas**, dos suites nuevas/63 casos frente a
  76 suites/915 de `e54fba9`.
- Casos: vínculo/hash/scope/protocolo/epoch ausentes o corruptos, matriz de
  19 mutadores ante ABA exacto y cabecera anterior sin vínculo, ciclo nuevo sin
  archivos/S3, rollback simulado creación/fence, respuesta de creación/claim
  perdida, no retrofit incluso con nuevo vínculo ofrecido, creación/checkpoint
  contra liberación, resultado S3 tardío sin confirmación/liberación y contador
  agotado/schema sin default/TTL. Tests existentes de fases/conteos/leases y
  contratos HTTP conservados, no eliminados para declarar compatibilidad.
- `npm run build` y `npm run test:integration:animal-writes:check`: aprobados.
  El arnés SOLO se compila; no se ejecutó de nuevo Mongo real del journal ni se
  atribuye su evidencia al nuevo protocolo.
- ESLint de TODOS los TypeScript nuevos/modificados y `git diff --check`:
  aprobados; formato TypeScript revisado con Prettier.
- Primer Jest: caché EPERM; repetido fuera del sandbox con autorización.
  Ajustados modelos/expectativas previas a los nuevos filtros y transacciones,
  y tipado del modelo de período. Regresión final completa aprobada. Aviso
  SDK/Node heredado no bloqueante, runtime/dependencias sin cambios.
- Dobles de modelos/sesiones/snapshots/S3: no prueban rollback/mayoría/índices/
  concurrencia Mongo o fin remoto reales. Sin Mongo/S3/AWS reales, arranque de
  AppModule, índices reales, migraciones, borrados, cambios IAM, despliegues,
  commits o push. Ocho suites globales heredadas siguen separadas; no se ejecutó
  ni se declara verde toda la suite global. Transferencia completa sigue deshabilitada.

### Bloque 2: vigesimoprimer subbloque, consumo único en transacción del llamador

Base `0bf5d9c` comprobada, rama codex/animal-transfer-planning y árbol limpio.
2026-10-26. Colaborador interno, NO commit de propiedad ni transferencia pública.

- [x] OwnershipArchiveEvidenceConsumption exportado como alias de la MISMA
      instancia MongoOwnershipArchiveMetadataRevalidation. consumeWithinTransaction
      exige sesión activa del mismo cliente Mongo y snapshot/primary/majority;
      NO abre/confirma/reintenta transacciones, ejecuta callbacks o llama a S3.
      El futuro llamador debe integrarlo dentro de SU transacción conjunta.
- [x] Request explícito: id/runId/archiveId UUID, revisión/hash de evidencia
      esperados. Relee metadatos/S3 terminales, definición/vínculo, período ACTIVE,
      misma reserva/dueño/versión/sin escritores y conteos. Hash es comparación
      técnica, no capacidad, firma, autorización o nuevo chequeo S3.
- [x] Nuevas corridas fijan pipelineFence de preparación/planes; ausencia distinta
      de cero, enteros seguros. Páginas/replays/consumo comparan los pins y los
      CAS escritos comparan ambos contadores junto a materialización/reserva.
      Avance de otro pipeline o corrida invalida la evidencia sin refijarla.
- [x] CAS de control, cabecera sin evidenceConsumption y corrida sin consumption
      van en la MISMA sesión. Recibo técnico ARCHIVE_EVIDENCE_CONSUMPTION_V1 con
      identidad/hash/epoch/revisiones/tiempo, sin payload clínico/URLs/keys/errores.
      Marcador a nivel de cabecera impide consumir vía otra corrida; TODOS sus
      mutadores y replays quedan cerrados, sin borrar/ignorar marcas malformadas.
      Estado READY no se presenta como estado de negocio; lecturas de datos conservadas.
- [x] Resultado provisional hasta commit del llamador; si su siguiente escritura
      falla debe abortar y propagar. Guardia fallida tras validar sesión intenta
      abortar y conserva error original, aun si abortar falla. Sesión inválida
      se rechaza sin consultas ni abortar transacción ajena no validada.
- [x] Dos consumidores no confirman ambos; respuesta perdida de commit deja
      recibo. Repetir, aun con mismo id, es conflicto, NO permiso de reejecución.
      Idempotencia y consulta de resultado DE NEGOCIO quedan para el orquestador.
      Consumir/confirmar sin cambios conjuntos sería uso incorrecto del colaborador;
      el recibo aislado no demuestra que se efectuó una transferencia.
- [x] Campos opcionales pipelineFence/consumption en corrida y evidenceConsumption
      en cabecera, sin default/backfill/índices/colecciones/TTL nuevos. Corridas
      previas sin pin no se consumen/adoptan; nueva corrida completa explícita
      solo bajo cabecera/reserva válida. No convertir cabeceras o journals previos.
- [x] Contrato frontend central completo actualizado: funciones, ajustes,
      anterior/nuevo, integración/errores y riesgos. Mismos HTTP/DTO/URLs/cuerpos/
      éxitos/errores públicos, incluido PUT animal primitivo. Sin clínica/IA/BDA/
      códigos/categorías/acceptedAt/48 h/nameHistory o reglas de vencimiento/cancelación.
- [ ] No evidencia de fin remoto/corte estable, permisos/retención, proyección/
      commit de referencias/propiedad/períodos/auditoría/eventos, llamador autorizado
      o integración de captura posterior. No activar aceptación/publicación.
- [ ] Verificar driver/sesión/transaction.options/cliente en Mongo real y al
      actualizar dependencias; implementación inspecciona cliente runtime @internal
      de mongodb 6 con cast localizado. Todas las réplicas deben respetar pins/
      marcadores. No proteger administración directa/restauraciones/usuarios internos
      que omitan el protocolo. Medir costes/latencia antes del rollout.

Detalle: [ownership-archive-evidence-consumption.md](./ownership-archive-evidence-consumption.md).

Validación:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **80 suites y 1050 pruebas aprobadas**, dos suites nuevas/53 casos y 19 casos
  adicionales en la matriz de mutadores existente frente a 78 suites/978 de `0bf5d9c`.
- Casos: digest/pins/IDs/revisión, ausencia distinta de cero, sesión inactiva/
  terminada/ajena/options incorrectas/modelos de otro cliente, consumo provisional
  y escritura conjunta SINTÉTICA, manifiesto vacío, consumidores concurrentes,
  reserva/pipeline/definición/digests/conteos cambiados, nueva corrida, reserva
  ganadora frente al snapshot, rollback posterior, CAS final fallido aun con error
  tragado, aborto fallido sin ocultar causa, respuesta de commit perdida sin permiso
  de reejecutar y cierre de 19 mutadores/replays ante marcador presente.
- `npm run build`, ESLint de TODOS los TypeScript nuevos/modificados y
  `git diff --check`: aprobados. Formato revisado con Prettier.
- `npm run test:integration:animal-writes:check`: compilación aprobada, NO ejecución
  del arnés Mongo del journal ni evidencia real de este bloque.
- Primer Jest: caché EPERM; repetido fuera del sandbox con autorización. Ajustados
  tipado de acceso al cliente runtime/readConcern y retorno del doble para lint.
  Regresión final completa aprobada; aviso SDK/Node heredado no bloqueante,
  sin cambiar runtime/dependencias o éxitos HTTP.
- Modelos/sesiones/snapshots y escritura conjunta SINTÉTICA: no prueban Mongo real,
  rollback/majority/índices/exclusión distribuida, pérdida de paquetes/commit incierto
  real o fin S3. Sin llamadas reales Mongo/S3/AWS, arranque de AppModule,
  infraestructura/contenedores, migraciones, índices reales, borrados, cambios IAM,
  despliegues, commits o push. Ocho suites globales heredadas siguen separadas;
  no se ejecutó ni se declara verde toda la suite global. Transferencia deshabilitada.

### Subbloque 22: arnés opt-in Mongo de consumo, preparado sin ejecución real

2026-10-26. Base comprobada: `043d467` (`feat(animal-transfers): add transactional
single-use evidence consumption`), rama `codex/animal-transfer-planning`, árbol
limpio al iniciar. No se asumió hash ni se descartaron cambios.

Implementado:

- [x] Comando/configuración separados `test:integration:archive-evidence`, con
      opt-in y URI propios, sin fallback a configuración de aplicación o journal.
      Namespace generado por caso `animalrecord_evidence_test_<UUID>`, marker y
      allowlist cerrada; dos conexiones/clientes independientes.
- [x] Reutilizar conexión/monitorización/drenaje/limpieza mediante hooks protegidos
      del arnés anterior, sin ampliar su prefijo/allowlist o suites descubiertas.
      Mongo local/puerto/replica set/primary/sesiones exigidos, sin AppModule/AWS.
- [x] Quince casos Mongo preparados: manifiesto con/sin archivos, consumo/insert
      sintético atómicos y visibilidad tras commit, rollback posterior del llamador,
      CAS final cero real aun tragando error, dos consumidores desde snapshot
      común, control ganado por consumidor, cuatro cambios competidores de
      reserva/pipeline, respuesta de aplicación perdida tras commit reconocido,
      sesión de cliente ajeno/options inválidas e índices únicos sin TTL.
- [x] Barreras de un uso/timeout y cierre ordenado. Recibos S3 sintéticos, sin
      operaciones remotas. Transacción explícita del llamador sin callback replay.
      Monitor de metadatos sin documentos/queries/URI, mismo transaction ID en
      control/cabecera/corrida/insert conjunto y snapshot/majority comprobables.
- [x] Veintiún casos nuevos sin conexión de guardas/aislamiento, barreras y
      dispatch de limpieza compartida: rechazo de colección extra cierra conexión
      sin borrar. Prefijo/marker/perfil del journal y evidencia incompatibles.
- [x] Documentación de ejecución/límites en
      [ownership-archive-evidence-mongo-integration.md](./ownership-archive-evidence-mongo-integration.md),
      con mapa/estrategia/consumo/arnés anterior actualizados. Contratos anterior/
      nuevo, ajustes, integración/errores, compatibilidad y riesgos centralizados
      en [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).

Validación y compatibilidad:

- `npm run build`, `npm run test:integration:animal-writes:check`, ESLint de TODOS
  los TypeScript nuevos/modificados y `git diff --check`: aprobados. Formato
  revisado con Prettier. La compilación de integración incluye ambos arneses.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **81 suites/1071 pruebas aprobadas**, frente a 80/1050 de la base. Nueva suite
  con 21 casos sin conexión, incluidos dobles de limpieza; NO quince casos Mongo.
  Corrección posterior de dos métodos async innecesarios para lint, con repetición
  de las dos suites de guardas afectadas; sin cambios de comportamiento.
- `--listTests` de cada comando descubre SOLO su archivo correspondiente; no
  ejecuta globalSetup ni conecta. Nuevo comando con opt-in explícitamente `0`
  rechaza en globalSetup como se esperaba, exit 1, antes de conectar.
- Primeros Jest/guardas rechazados por EPERM de caché del sandbox; repetidos fuera
  de él con autorización. Rechazo opt-in repetido manteniendo `0`. Aviso SDK/Node
  heredado no bloqueante, sin cambios de versiones/dependencias.
- Sin cambios al runtime HTTP, DTO, éxito/errores o PUT animal primitivo, schemas
  de aplicación, negocio médico/IA/BDA/nameHistory. Flutter no requiere ajustes
  por este bloque ni debe interpretar consumo como capacidad pública.
- No se ejecutaron pruebas contra Mongo/S3/AWS reales, contenedores, índices o
  borrados reales, infraestructura, migraciones, despliegues, commits o push.
  Quince casos reales preparados, todavía NO validados. Las once pruebas reales
  anteriores del journal no los cubren. Ocho suites globales heredadas con fallos
  siguen separadas; no se ejecutó ni se declara verde toda la suite global.

Limitaciones y siguiente paso:

- Seleccionar y autorizar explícitamente replica set local desechable, revisar
  puerto/topología/versiones, ejecutar el nuevo arnés y registrar resultado y
  limpieza. Este bloque NO autoriza arrancar infraestructura ni activar opt-in.
- La deriva epoch se inyecta sumando dos con el mismo lock; no ejecuta cancelación
  ni secuencia funcional release/reacquire. Recibos remotos y escritura conjunta
  son sintéticos. Error inyectado tras commit no simula fallo de red del driver.
- Después: integración de proyección/commit de negocio, autorización/idempotencia,
  evidencia remota/corte estable, permisos/retención/antecedentes integrados.
  Mayoría multinodo/failover/red/S3 siguen pendientes incluso si el arnés pasa.
  No recuperar legacy/MAY_RUN o incertidumbre remota por edad/error ni inventar
  vencimiento/cancelación. Transferencia completa permanece deshabilitada.

### Subbloque 23: primera validación real del consumo e integridad del snapshot

2026-10-26. Base comprobada `9cbf17d`, rama codex/animal-transfer-planning,
HEAD/origin coincidentes y árbol limpio al retomar. Docker apagado; se obtuvo
autorización expresa para iniciarlo, crear Mongo desechable, ejecutar los quince
casos y eliminar exclusivamente datos/contenedor sintéticos de este ensayo.

Completado:

- [x] MongoDB 8.0.34/FCV 8.0, replica set animalrecord_evidence_test de UN miembro,
      primary y sesiones comprobados. Docker 28.3.2, imagen local fijada por
      digest, puerto 127.0.0.1:27018, tmpfs sin binds/mounts existentes, --rm,
      límites 1 GiB/CPU y etiquetas/ID propios. Sin .env ni AppModule.
- [x] Primer intento real: 14 fallos/1 aprobada, ANTES de consumir evidencia.
      Mongoose eliminaba objetos vacíos del payload y rompía el contentHash.
      Reproducido sin conexión con documentos Mongoose: dos casos fallidos antes
      de la corrección, snapshots nuevos y retenidos.
- [x] Corregir OwnershipArchiveEntrySchema con minimize=false para preservar el
      snapshot exacto. No cambia hash/canonicalización, validadores o reglas de
      negocio. El arnés siembra entradas con create, igual que append real, sin
      alterar datos sintéticos para eludir la guarda. No rehash/backfill/reparación.
- [x] Segundo intento: **1 suite/15 pruebas Mongo reales aprobadas**, 9.09 s.
      Consumo e insert sintético en misma transacción, snapshot/majority,
      visibilidad/rollback, CAS final cero y error capturado, dos consumidores,
      ambos órdenes de control, cambios de fences/reserva, opciones/sesión ajena,
      índices únicos sin TTL y observación perdida DESPUÉS del commit reconocido.
- [x] Limpieza verificada: treinta bases temporales de ambos intentos ausentes,
      consultadas por sus nombres EXACTOS. Identidad/etiquetas/aislamiento de
      contenedor revalidados antes de detenerlo por ID; --rm lo eliminó. Ningún
      otro contenedor detenido/eliminado. Docker Desktop sigue abierto.
- [x] Registrar entorno, comandos, primer fallo/arreglo, resultados, treinta nombres
      y limpieza en [ownership-archive-evidence-mongo-validation.md](./ownership-archive-evidence-mongo-validation.md).
      Actualizar mapa/estrategia/preparación/consumo/arnés y descripción técnica
      médica del snapshot. Impactos centralizados en la guía frontend (subbloque 23).

Validación y compatibilidad:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **82 suites/1073 pruebas aprobadas**, frente a 81/1071. Dos casos nuevos sin
  conexión de serialización/payload/bindings/hash. Los quince casos Mongo reales
  se cuentan por separado y NO prueban S3 o commit de negocio completo.
- `npm run build`, `npm run test:integration:animal-writes:check`, ESLint de todos
  los TypeScript nuevos/modificados y `git diff --check`: aprobados. Formato con
  Prettier. Sandbox denegó named pipe Docker; ensayos fuera con autorización.
  Aviso SDK/Node heredado no bloqueante; versiones/dependencias conservadas.
- Cambia la serialización de NUEVAS entradas de archivo, no el payload/hash que
  debe conservarse. Entradas ya podadas seguirán rechazadas: no inventar {},
  rehashéar, adoptar o restaurar por inferencia; cualquier intervención necesita
  inventario/protocolo/autorización propios. No se inspeccionaron datos reales
  de aplicación. Todos los escritores deben usar el schema corregido.
- Sin cambios a HTTP/DTO/éxitos/errores o PUT animal primitivo, clínica/IA/BDA,
  códigos/categorías/acceptedAt/48 h/nameHistory (nombres). Flutter sin ajustes,
  pero impacto de integridad/compatibilidad/errores registrado centralmente en
  [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md).
- SÍ hubo Mongo/Docker local temporal autorizado e índices/borrados de prueba.
  NO hubo S3/AWS real, datos de aplicación, migraciones, despliegues, commits o
  push. Ocho suites globales heredadas con fallos siguen separadas; no se ejecutó
  ni se declara verde toda la suite global. No habilita transferencias.

Limitaciones y siguiente paso:

- Mayoría de UN miembro no prueba replicación multinodo/failover/particiones.
  Error de respuesta se inyecta en aplicación tras commit reconocido, no en red
  ni UnknownTransactionCommitResult. Epoch +2 es deriva sintética, no cancelación
  o release/reacquire funcional. Dos clientes del mismo Jest, no dos backends.
- Recibos S3 e insert conjunto sintéticos; no prueba fin remoto/corte estable,
  captura completa entre períodos ni propiedad/referencias/períodos/eventos.
- Siguiente bloque concreto: proyección PURA de referencias destinatarias desde
  snapshots/planes e intenciones/registros generacionales verificados. Validar
  conjunto/procedencia y no mutación, sin activar/escribir colecciones de negocio.
  Después integrar commit conjunto, autorización/idempotencia y evidencia remota.
  Permisos/retención/captura posterior/OTP/solicitudes/notificaciones pendientes.
  No recuperar legacy/MAY_RUN por edad/error ni inventar cancelación/vencimiento.

### Subbloque 24: proyección pura del expediente destinatario

2026-10-26. Base comprobada `8c90cb4`, rama codex/animal-transfer-planning,
HEAD/origin coincidentes y árbol limpio al retomar. Sin descarte de cambios,
commits, push, migraciones, despliegues o nueva operación real de infraestructura.

Implementado:

- [x] Función de dominio buildArchiveRecipientProjection y protocolo
      ARCHIVE_RECIPIENT_PROJECTION_V1: recibe archivo/entradas/manifiesto/registros
      completos y codecs puros del backend; sin provider/llamador, HTTP, Mongo/S3.
- [x] Validar reserva original sin consumir, READY/PLANNED/materialización
      generacional terminal, identidad/hash de planes reconstruidos, intención/
      revisión/registros PREPARED, unicidad/cobertura/conteos y procedencia.
      Todos los usos de archivos compartidos deben coincidir; no huérfanos,
      registros extra, leases, rutas arbitrarias o fallback a finales V1.
- [x] Clonar payloads y sustituir solo paths conocidos con destinos efectivos
      verificados; URL HTTPS reversible por el codec o KEY médica. Cambiar ownerId
      solo en candidatos vigentes de animal/documento, conforme al plan existente.
      Mantener antecedentes como RETAINED_READ_ONLY, dueño/identidad/procedencia
      originales. No interpreta clínica, altera códigos/acceptedAt/48 h/nameHistory.
- [x] Resultado privado con definición/reserva/planes/materialización, entries,
      media deduplicada y projectionHash canónico. Determinista aun con listas
      desordenadas, sin timestamps/UUIDs nuevos; no comparte objetos mutables
      con las entradas. No persistir/loguear ni exponer como DTO o canCommit.
- [x] Una suite nueva con 57 casos sintéticos y fixture de conjunto: ficha/foto,
      diario/audio/archivos compartidos, dos referencias médicas al mismo archivo,
      antecedentes y devolución a A, congelación/no mutación/aislamiento, orden,
      conjunto vacío de archivos, metadatos Mongo, integridad/procedencia, paths
      desconocidos y errores de codecs. Primer intento corrigió solo un fixture
      de devolución cuyo progreso de plan conservaba el hash anterior; sin relajar
      guardas para aceptar estado inconsistente.
- [x] Detalle en [ownership-archive-recipient-projection.md](./ownership-archive-recipient-projection.md).
      Actualizar mapa/estrategia/planes/registros/consumo y nota técnica médica;
      compatibilidad central en frontend-animal-transfer-foundations.md, bloque 24.

Validación y compatibilidad:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **83 suites/1130 pruebas aprobadas**, frente a 82/1073. Nueva suite/57 pruebas.
- `npm run build`, `npm run test:integration:animal-writes:check`, ESLint de TODOS
  los TypeScript nuevos/modificados y `git diff --check`: aprobados. Prettier
  aplicado. Jest fuera del sandbox con autorización por EPERM de caché conocido.
- Sin cambios de esquemas/índices/TTL/backfill/dependencias, endpoints/DTO/éxitos/
  errores/URLs existentes o PUT animal primitivo. Sin cambios del flujo activo
  médico/IA/BDA, códigos/categorías/extracción/acceptedAt/48 h/nameHistory (nombres).
  Flutter sin ajustes por este bloque; no aplicar candidatos con los CRUD existentes.
- Pruebas sintéticas SIN Mongo/S3/AWS reales, Docker/infraestructura, migraciones,
  despliegues, commits o push. Las quince pruebas Mongo del bloque 23 tienen otro
  alcance; no prueban este proyector integrado. Ocho suites globales heredadas
  con fallos siguen separadas; no se declara verde la suite global.

Limitaciones y siguiente paso:

- Proyección local del conjunto recibido, no captura coherente actual o prueba
  de vigencia del control/período/S3. No exige corrida S3 terminal ni consume
  evidencia, autoriza decisión/OTP, activa medios, cambia dueño, cierra/abre
  períodos o registra eventos. Codecs deben ser puros/de confianza y restringir
  origen; candidato privado en memoria, sin garantía de tamaño/BSON constante.
- Hash de proyección no es firma, idempotencia de negocio o permiso. Marcadores
  consumidos se rechazan; no se reabren archivos o rehashéan snapshots anteriores.
  Sigue pendiente corte estable, retención/permisos históricos y commit conjunto.
- Siguiente subbloque concreto: lectura interna coherente del conjunto para la
  proyección bajo sesión del llamador y comprobación de fences/reserva, con tests
  de deriva/consumo concurrente. Sin escrituras de negocio o publicación. Después
  integrar commit conjunto y evidencia remota, captura posterior/OTP/solicitudes/
  notificaciones. No levantar guarda inicial ni inventar cancelación/vencimiento
  o recuperar legacy/MAY_RUN por edad/error. Transferencia completa deshabilitada.

### Subbloque 25: lectura de proyección en la transacción del llamador

2026-10-26. Base comprobada `33aa3dd`, rama codex/animal-transfer-planning,
HEAD/origin coincidentes y árbol limpio al retomar. Sin descarte de cambios,
commit/push, despliegues, migraciones o ejecución real de infraestructura.

Implementado:

- [x] Colaborador readRecipientProjectionWithinTransaction(selection, session,
      urlForKey), exportado como OwnershipArchiveProjectionRead, alias de la MISMA
      instancia Mongo de revalidación/consumo. Selección sin ID de consumo: UUIDs
      de corrida/archivo y revisión/hash esperados. Respuesta privada
      ARCHIVE_PROJECTION_READ_V1 con selección explícita releída y candidato.
- [x] Validación compartida de selección y guarda de sesión del consumo; conserva
      ID/errores/recibo y comportamiento del consumo existente. Exige sesión activa
      snapshot/primary/majority y mismo cliente en todos los modelos ANTES de queries;
      una sesión no validada no se aborta ni se consulta con ella.
- [x] Releer corrida/cabecera/período/control y validar reserva original drenada,
      versión/dueño/transferId/hora/epoch, pins de preparación/planes/materialización,
      observaciones Mongo/S3 terminales y no consumidas. No retroadapta legacy.
- [x] Conteos y conjunto completo en la MISMA sesión, queries secuenciales por
      cursor ascendente de hasta 100 filas, con presupuesto de una fila excesiva
      y rechazo ante incompletos/duplicados/páginas inconsistentes. Proyección pura
      valida el conjunto y conserva datos/snapshots/planes originales.
- [x] Reconstruir entryDigest/fileDigest/observationDigest y cursores/conteos contra
      la corrida. Un payload con plan nuevo válido pero distinto del observado
      también se rechaza; hash/contadores ofrecidos no sustituyen esa comparación.
- [x] Sin escrituras propias, consumo o revisiones nuevas; no S3 o ciclo de sesión
      propio/reintentos. Error tras validar sesión intenta abortar transacción
      completa del llamador; falla de aborto no oculta causa. No implica rollback
      global o fin remoto. Un snapshot no adquiere lock ni ve necesariamente un
      competidor posterior: futuro consume/CAS obligatorio en la MISMA transacción.
- [x] Suite nueva con 42 casos simulados: sesión/options/modelos ajenos, selección,
      conjuntos con/sin archivos/retención, paginación >100, queries con la sesión,
      ausencia de writes, aislamiento de salida, digests/cursores falsos, cambios
      de fences/epoch/período/consumo, páginas anómalas, aborto preservando causa,
      snapshot viejo que devuelve candidato y consumo competidor que impide la
      confirmación conjunta obsoleta en el doble. Exportación interna sin endpoint.
- [x] Contrato/límites en [ownership-archive-projection-read.md](./ownership-archive-projection-read.md),
      mapa/estrategia/proyección/consumo y nota técnica médica actualizados.
      Impactos centralizados en frontend-animal-transfer-foundations.md, bloque 25.

Validación y compatibilidad:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **84 suites/1172 pruebas aprobadas**, frente a 83/1130. Suite nueva/42 casos;
  suites de consumo/validación compartida conservadas. Focalizadas: 3 suites/95.
  Repetida la suite nueva (42 casos) al precisar la consulta que fija el snapshot
  antes del competidor; el inicio de sesión por sí solo no lo fija en Mongo.
- `npm run build`, `npm run test:integration:animal-writes:check`, ESLint de todos
  los TypeScript nuevos/modificados y `git diff --check`: aprobados. Prettier aplicado.
  Primer Jest bloqueado por EPERM de caché; repetido fuera del sandbox con
  autorización. Ajustados tipos de retornos/resultados Jest para lint, sin cambiar
  comportamiento de negocio. Aviso SDK/Node heredado no bloqueante.
- Sin schemas/índices/TTL/backfill/dependencias o cambios HTTP/DTO/éxitos/errores/
  URLs existentes/PUT animal primitivo. Sin cambios clínica/IA/BDA/códigos/
  categorías/extracción/acceptedAt/48 h/nameHistory (nombres). Flutter sin ajustes;
  candidato/selección privados no son DTO, estado de transferencia o permiso.
- Sin Mongo/S3/AWS real, Docker/infraestructura, migraciones, índices/borrados
  reales, despliegues, commits o push. Quince pruebas Mongo del bloque 23 no
  validan esta lectura. Ocho suites globales heredadas con fallos siguen aparte;
  no se ejecutó ni se declara verde la suite global.

Limitaciones y siguiente paso:

- Coherente con SU snapshot, no estado último o exclusión de otro consumidor.
  Repetir un find en la misma sesión no actualiza el snapshot. Futuro llamador
  debe autenticar/autorizar, consumir evidencia y confirmar TODAS las escrituras
  en una única transacción, sin cachear candidato como capacidad. No se prueba
  que el llamador haya consumido o escrito todo el negocio.
- Páginas acotadas, conjunto/candidato completos acumulados en memoria; medir
  tamaño/duración antes de producción. Codecs puros de confianza, sin I/O. No
  liga projectionHash a recibo durable/idempotencia de negocio. Sin garantía de
  corte estable S3/efectos tardíos o recuperación legacy/MAY_RUN por edad/error.
- Siguiente subbloque concreto: preparar extensión OPT-IN del arnés Mongo para
  lectura + consumo/escritura sintética en MISMA sesión, snapshot obsoleto y dos
  clientes. Compilar/validar guardas sin infraestructura; ejecutar realmente con
  autorización aparte. Después commit conjunto/evidencia remota, retención/
  permisos/captura posterior/OTP/solicitudes/notificaciones. No inventar reglas de
  cancelación/vencimiento ni levantar guarda inicial. Transferencia deshabilitada.

### Subbloque 26: arnés opt-in preparado del lector y consumo conjuntos

2026-10-26. Base comprobada `1590c68`, rama codex/animal-transfer-planning,
HEAD/origin coincidentes y árbol limpio al retomar. Sin descartar cambios,
commits/push/despliegues/migraciones o infraestructura real.

Implementado:

- [x] Comando/configuración nuevos test:integration:archive-projection y
      jest-archive-projection-mongo.json. Opt-in y URI propios obligatorios:
      ARCHIVE_PROJECTION_MONGO_TESTS/ARCHIVE_PROJECTION_MONGO_TEST_URI. Sin fallback
      a app/journal/evidencia. GlobalSetup rechaza antes de conectar.
- [x] Reutilizar aislamiento/namespace UUID por caso, marker/lista cerrada y
      limpieza del fixture de evidencia, sin nuevas colecciones o cambios al
      protocolo de limpieza. Parser loopback estricto y hello previos conservados.
      Los tres comandos descubren un archivo distinto; npm test excluye el nuevo.
- [x] Extraer siembra común del fixture conservando valores por defecto del arnés
      anterior. Datos nuevos de diario/compartidos/retención/devolución y cantidad
      opcional para paginación; observación S3 sintética paginada hasta terminal
      con presupuesto. Sin S3 real ni llamador operativo de aplicación.
- [x] Veinte escenarios Mongo preparados: lectura sin writes + consumo/insert
      técnico en misma sesión en cuatro conjuntos (archivos/vacío/antecedentes/
      devolución), rollback posterior, dos fallos del lector abortando writes
      previos, lectura snapshot antigua sin lock, competidor después de leer,
      dos lectores competidores, cuatro cambios de fences/epoch tras lectura,
      payload/plan local distinto de observación, tres sesiones/options inválidas,
      101 registros/archivos/entradas y error de aplicación tras commit reconocido.
- [x] Comprobar en esos escenarios identidad transaccional de TODAS las queries/
      writes monitorizadas, snapshot/majority, conservación de reserva/READY,
      selección releída, un ganador y ausencia de marcadores/inserts parciales.
      Son aserciones PREPARADAS, no resultados Mongo de este bloque.
- [x] Diecinueve casos nuevos sin conexión de opt-in, URI, configuración y
      descubrimiento separado/exclusión de Jest ordinario. Guardas existentes
      de namespace/limpieza conservadas. Tres suites de guardas: 59 aprobadas.
- [x] Documentar alcance/límites en
      [ownership-archive-projection-mongo-integration.md](./ownership-archive-projection-mongo-integration.md),
      con mapa/estrategia/lector/arnés anterior actualizados. Compatibilidad
      central en frontend-animal-transfer-foundations.md, subbloque 26.

Validación y compatibilidad:

- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **85 suites/1191 pruebas aprobadas**, frente a 84/1172. Suite nueva/19 guardas
  SIN conexión; las veinte pruebas Mongo preparadas NO forman parte del resultado.
- `npm run build`, `npm run test:integration:animal-writes:check`, ESLint de todos
  los TypeScript nuevos/modificados y `git diff --check`: aprobados. Prettier aplicado.
- --listTests de los tres comandos: cada uno descubre solo su propia suite.
  Nuevo comando con opt-in explícitamente 0 rechaza en globalSetup, exit 1,
  antes de conexiones. Variables restauradas en finally. Jest/guarda fuera del
  sandbox con autorización por EPERM conocido; aviso SDK/Node heredado no bloqueante.
- Sin código runtime/schemas/índices/TTL/backfill/dependencias de aplicación
  modificados. Mismos HTTP/DTO/URLs/cuerpos/éxitos/errores, incluido PUT animal
  primitivo. Sin cambios clínica/IA/BDA/códigos/categorías/extracción/acceptedAt/
  48 h/nameHistory (nombres). Flutter sin ajustes; no existe nuevo recibo de negocio.
- Sin Mongo/S3/AWS o Docker reales, infraestructura, índices/borrados reales,
  migraciones, despliegues, commits o push. Los quince casos del bloque 23
  validaron otra suite/alcance. Ocho suites globales heredadas con fallos siguen
  separadas; no se ejecutó ni se declara verde la suite global.

Limitaciones y siguiente paso:

- Veinte escenarios SOLO preparados/compilados; aún no se conoce resultado,
  duración o limpieza reales de esta suite. El hash guardado por el TEST es
  técnico, no payload clínico/candidato entero ni idempotencia de negocio.
  Recibos S3 sintéticos incluso al ejecutarlo. Sin callback replay automático.
- Consultar primero para fijar snapshot; un snapshot viejo puede devolver un
  candidato y confirmar SOLO lecturas, pero no es lock/permiso. Futuro commit
  debe consumir y escribir todo en MISMA transacción. Epoch +2 es inyección,
  no cancelación/release/reacquire; error tras commit no es fallo de red del driver.
- Siguiente subbloque concreto: autorizar y ejecutar este arnés en replica set
  local dedicado/desechable seleccionado; confirmar topología/puerto/versiones
  y registrar resultados, fallos/arreglos y limpieza. No activar opt-in o arrancar
  infraestructura automáticamente. Después integrar commit conjunto/evidencia
  remota, retención/permisos/captura posterior/OTP/solicitudes/notificaciones.
  No inventar vencimiento/cancelación ni recuperar legacy/MAY_RUN por edad/error.
  Transferencia completa sigue deshabilitada.

### Subbloque 27: primera ejecución real del lector y consumo conjuntos

2026-10-26. Base comprobada `e72ec8e`, rama codex/animal-transfer-planning,
HEAD/origin coincidentes y árbol limpio al retomar. Entorno temporal y ejecución
de veinte casos autorizados expresamente; sin modificar código fuente, fixtures,
schemas o pruebas para hacerlos pasar. Solo documentación al cerrar.

Completado:

- [x] Crear servidor desechable con imagen local fijada por digest (--pull never),
      MongoDB 8.0.34/FCV 8.0, replica set animalrecord_projection_test de UN miembro,
      primary/sesiones comprobados. Docker 28.3.2 ya abierto, puerto solo loopback
      127.0.0.1:27018, --rm, tmpfs sin binds/mounts existentes, límites y etiquetas
      propios. No .env/AppModule o datos de aplicación.
- [x] Primera ejecución real: **1 suite/20 pruebas aprobadas**, 13.96 s. Sin fallos
      o arreglos. Lectura sin writes + consumo/insert técnico en MISMA transacción,
      identidad de sesión de queries/writes, snapshot/majority, cuatro conjuntos
      con archivos/vacío/antecedentes/devolución y conservación de reserva/READY.
- [x] Confirmar límites/carreras reales: snapshot ya fijado puede devolver datos
      antiguos y confirmar SOLO lecturas después de otro consumo. No es lock.
      Consumo posterior obsoleto no confirma su insert frente a otro consumidor
      o cambios de epoch/preparación/planes/materialización. Relectura en misma
      sesión no actualiza snapshot; otro lector nuevo rechaza evidencia obsoleta.
- [x] Rollback por fallo posterior y por errores de lectura que abortan writes
      previos aun capturando error; dos lectores compitiendo; divergencia válida
      de payload/plan frente a digests; sesión ajena/options incorrectas; 101
      entradas/archivos/registros (caso completo 1.808 s, no benchmark productivo)
      y error de aplicación tras commit reconocido sin reconsumo.
- [x] Verificar ausencia de las VEINTE bases de prueba por sus nombres EXACTOS.
      Revalidar ID/etiquetas/--rm/aislamiento de contenedor y detenerlo por ID exacto;
      --rm lo eliminó, consulta posterior sin resultados. PostgreSQL existente no
      intervenido y sigue healthy. Docker/imagen en caché permanecen disponibles.
- [x] Registrar entorno/comandos/veinte nombres/resultados/limpieza y límites en
      [ownership-archive-projection-mongo-validation.md](./ownership-archive-projection-mongo-validation.md).
      Actualizar mapa/estrategia/arnés/lector/proyección y nota técnica médica.
      Impacto central frontend-animal-transfer-foundations.md, subbloque 27.

Validación y compatibilidad:

- `npm run test:integration:archive-projection`: **20/20 aprobadas** en el entorno
  local descrito, adaptadores/transacciones Mongo reales. DOS clientes de un
  mismo Jest, no dos procesos del backend. Recibos S3 e insert siguen SINTÉTICOS.
- `npm run build`, `npm run test:integration:animal-writes:check` y
  `git diff --check`: aprobados en este bloque. Sin TypeScript nuevo/modificado:
  ESLint no aplica. Docker/Jest fuera del sandbox con autorización por named
  pipe/caché, sin modificar configuración persistente.
- Regresión ordinaria de la BASE: 85 suites/1191 pruebas del subbloque 26. No se
  repitió al cambiar solo documentación; no presentarla como nueva ejecución ni
  sumar los veinte Mongo al número ordinario. Ocho suites globales heredadas
  siguen como deuda separada; no se ejecutó ni se declara verde la suite global.
- Mismos runtime/HTTP/DTO/URLs/cuerpos/éxitos/errores y PUT animal primitivo.
  Sin cambios clínica/IA/BDA/códigos/categorías/extracción/acceptedAt/48 h/
  nameHistory (nombres), schemas/índices de aplicación/dependencias. Flutter sin
  ajustes; un candidato/hash/registro PREPARED no representa transferencia.
- SÍ hubo Mongo/Docker temporal autorizado y creación/borrado de datos/índices
  sintéticos. NO S3/AWS real, datos de aplicación, migraciones, despliegues,
  commits o push. No habilita propiedad/publicación/transferencia.

Limitaciones y siguiente paso:

- Mayoría de UN miembro no prueba multinodo/durabilidad distribuida/failover/
  particiones, muerte/reinicio de procesos o rollout mixto. Error tras commit
  es de aplicación, no fallo de red/UnknownTransactionCommitResult. Epoch +2
  no ejecuta cancelación o release/reacquire funcional.
- Veinte casos no acreditan corte estable S3/fin remoto, IAM/lifecycle/retención,
  permisos históricos/captura completa entre períodos o aplicación real de
  referencias/propiedad/períodos/eventos/idempotencia. Sigue sin llamador operativo.
- Siguiente bloque concreto: auditar TODOS los escritores/efectos remotos del
  expediente (journal, activeWrites, tickets/PUT emitidos, promociones/copias e IA)
  y documentar matriz/contrato de evidencia para CORTE ESTABLE S3 antes del commit
  de negocio. Separar garantías actuales, protocolos faltantes y ensayos reales
  necesarios; no inferir fin por tiempo/error/ausencia de tokens/HEAD. Revisión
  interna sin autorización de AWS, limpieza, recuperación o publicación. Después
  implementar garantías pendientes y commit conjunto/autorización/idempotencia,
  retención/permisos/captura posterior/OTP/solicitudes/notificaciones.
  Vencimiento/cancelación pendientes; no recuperar legacy/MAY_RUN por edad/error.

### Subbloque 28: auditoría de escritores y contrato propuesto de corte S3

Base comprobada: `2a4be2e`, rama `codex/animal-transfer-planning`, árbol limpio;
últimos commits revisados. Sin commit/push/fetch, cambios de runtime, schemas,
índices o migraciones. Revisión local y documentación pública AWS; sin operaciones
de cuenta AWS/S3, Mongo o Docker.

- [x] Matriz de catorce grupos de escritores/efectos, fuentes y garantías en
      [animal-transfer-stable-s3-cut.md](./animal-transfer-stable-s3-cut.md).
      Incluye coordinación/journal, PUT nuevos/legacy, promociones/borrados,
      ingreso/BDA/fallback/revisión/reemplazo/compensación médica, migración,
      histórico/staging, materialización y observación/consumo.
- [x] Brechas concretas: copias histórico/staging sin condición de destino;
      copias/PUT médicos sin pin o condición de destino; ARN persistido después
      de iniciar BDA; restauración médica sobre la misma clave; borrado compartido
      que oculta errores y DeleteObjects médico sin comprobar errores por objeto.
      Lease/fence Mongo no impiden que un efecto remoto en vuelo termine tarde.
- [x] Contrato técnico PROPUESTO de cobertura, intención/autorización por efecto,
      evidencia de fin o aislamiento, revisión/retención y vínculo al futuro commit.
      Ningún ledger, estado persistido, política AWS o autorizador nuevo implementado.
- [x] Seis carreras documentadas y ensayos pendientes; no se afirman reproducidas.
      Inventario actual omite journals ya terminados sin claim/lock; no acredita
      cobertura de efectos ni muerte de proceso. Impacto central en guía frontend,
      subbloque 28; contratos HTTP y PUT animal primitivo sin cambios.

Validación: revisión estática y contraste con contratos públicos AWS, comprobación
de 37 enlaces locales nuevos y `git diff --check` (incluido chequeo separado de
espacios finales del documento nuevo). No se ejecutaron build/tests de runtime
por ser documentación solamente. Última regresión ordinaria sigue siendo la del
subbloque 26: **85 suites/1191 pruebas**; Mongo lector/consumo del subbloque 27:
**1 suite/20 pruebas** en un nodo. No son nuevas ejecuciones ni pruebas S3/BDA;
persisten las ocho suites globales heredadas con fallos ajenos registradas antes.

Compatibilidad/limitaciones: sin cambios clínicos, extracción, códigos, 48 h,
nameHistory (nombres), interfaces públicas, permisos o reglas de transferencia.
Auditoría no demuestra exhaustividad de despliegues antiguos/admin/IAM/lifecycle.
MAY_RUN, LOCALLY_FINISHED, error y vencimiento no acreditan fin remoto o rollback.
No recuperar legacy/MAY_RUN por edad/error ni habilitar transferencia completa.
Vencimiento/cancelación siguen pendientes; estrategia funcional médica intacta.

Siguiente bloque concreto: lector interno paginado de evidencia local de journals
por animal, incluidos terminales sin activeWrites; contrato mínimo, consulta/índice,
cursor/límite y pruebas de errores/compatibilidad. No `canCommit`, recuperación,
API pública ni cierre S3. Después ledger/autorización por efecto, protección de
histórico/staging y retención verificable; tickets/BDA necesitan cobertura propia
antes de integrar el llamador de negocio y su commit conjunto.

### Subbloque 29: lector interno paginado de journals por animal

Base comprobada: `96e05eb`, HEAD y referencia origin coincidentes en
`codex/animal-transfer-planning`, árbol limpio; sin fetch/commit/push. El bloque
28 quedó confirmado. Contrato/consulta/índice definidos antes de implementar en
[animal-write-journal-inventory.md](./animal-write-journal-inventory.md).

- [x] AnimalWriteJournalInventory y puerto de lectura independiente, exportados
      como servicio interno desde AnimalWriteJournalModule/AnimalModule. Sin
      controller, job, consultas al arranque o cambios del coordinador/escritores.
- [x] Filtro por claim del animal, sin excluir terminales, versiones previas,
      estados inciertos o UNSPECIFIED. Incluye journals sin tokens/control actual.
      Cursor UUID exclusivo por operationId, orden simple por id; default 20,
      máximo 50 más lookahead. Valida tamaño, orden y scope de toda la página.
- [x] Lectura primary/majority, proyección permitida, ejecución Mongo limitada
      con maxTimeMS 5000. Reconstruye salida mínima y solo el claim consultado;
      rechaza claims coincidentes ausentes/duplicados. Omite actor, otros animales,
      auditoría de recuperación, datos clínicos/payloads/URLs/errores.
- [x] coverage INCOMPLETE y remoteEffects NOT_ASSESSED siempre, incluso vacío.
      Conserva protocolo/ownershipVersion ausentes en legacy y fechas de permiso
      aunque callback sea NOT_INVOKED. No interpreta antigüedad ni declara
      recuperable, fin remoto, rollback, permiso de commit o snapshot entre páginas.
- [x] Índice compuesto recomendado documentado, NO declarado en schema ni creado;
      índices existentes sin cambios, sin migración. Coste/plan real e índice deben
      verificarse antes de integrar un caller operativo. Timeout no da falso vacío.
- [x] Dos suites nuevas (33 pruebas) y wiring DI ampliado, con modelos simulados;
      impacto completo centralizado en guía frontend, subbloque 29.

Validación:

- `npm run build`: correcto.
- ESLint de los siete archivos TypeScript nuevos/modificados: correcto.
- Pruebas focalizadas del lector/adaptador/wiring: 3 suites/34 pruebas correctas.
  El primer intento no ejecutó pruebas por EPERM al renombrar caché Jest en el
  sandbox; repetición autorizada fuera del sandbox correcta, sin cambiar protocolo.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **87 suites/1224 pruebas correctas**. No es la suite global; permanecen las ocho
  suites heredadas con fallos ajenos previamente registradas, no reevaluadas aquí.
- `git diff --check`, 11 enlaces locales nuevos y espacios finales de los seis
  archivos nuevos: correctos.

Compatibilidad/limitaciones: éxitos/errores HTTP, incluido PUT animal primitivo,
DTO, URLs, permisos, reglas clínicas/48 h y nameHistory (nombres) intactos. Puerto
existente de escritura sin cambios. No índices/TTL/dependencias/migraciones nuevos,
ni acceso real Mongo/S3/AWS/Docker. Mocks no prueban planes de consulta, mayoría
real, failover o cobertura global. IDs nuevos menores al cursor pueden omitirse;
los estados pueden avanzar entre páginas. El lector no adquiere fence ni modifica
claims/reservas/journals. Requiere autorización explícita del futuro caller y
protocolo distinto para evidencia de efectos legacy/MAY_RUN, tickets y BDA.

Siguiente bloque concreto: definir contrato durable y máquina de estados de
intención/autorización por efecto para promociones de foto/diario. Incluir identidad
de operación, todos los intentos/retries del SDK, autorización frente a revocación
y respuesta perdida; probar las carreras antes de integrar dispatch real. Una
autorización concedida conserva incertidumbre hasta evidencia suficiente; no
convertir ausencia de envío registrado en permiso para recuperar. Ledger remoto,
retención/histórico/staging y commit de negocio siguen pendientes; transferencia
completa deshabilitada y vencimiento/cancelación sin decidir.

### Subbloque 30: contrato y máquina pura de efectos de promoción

2026-10-26. Estado real verificado antes de editar: rama
`codex/animal-transfer-planning`, árbol limpio, HEAD `4909732`
(`feat(animal-transfers): add paginated write-journal inventory`), anterior
`96e05eb`. Últimos seis commits revisados; sin asumir que el dato previo seguía
vigente. Sin fetch, descarte de cambios, commit/push/migraciones o despliegue.

Trabajo terminado:

- [x] Revisión de controllers/casos de uso de foto/diario, AnimalMediaUploads,
      adaptador de promoción, caller compartido LegacyAnimalMediaCopier y journal/
      coordinador. Hoy no se transmite el handle del journal al callback ni al
      ticket. SDK instalado client-s3 3.1003.0/middleware-retry 4.4.39 inspeccionado:
      un client.send puede envolver varios next/intentos; configuración intacta.
- [x] Contrato registrado antes del código en
      [animal-media-promotion-effects.md](./animal-media-promotion-effects.md).
      Separa modelo puro implementado de persistencia durable/dispatch propuestos,
      sin modificar reglas funcionales aprobadas o decidir cancelación/vencimiento.
- [x] Modelo MEDIA_PROMOTION_EFFECT_MODEL_V1 sin provider/caller runtime:
      vínculo local de operación/instancia/animal/dueño/versión/kind con journal
      transaccional OPEN/MAY_RUN/ACQUIRED; efecto UUID y definición/hash inmutables
      de bucket, uploadId, origen fijado/revisión/digest/tamaño, MIME y destino
      con creación condicional. Solo promociones ordinarias nuevas, no legacy,
      tickets sellados o generaciones. Modelo no relee/cerca journal/control.
- [x] Intenciones por intento UUID/ordinal/instancia de dispatcher; INITIAL,
      APPLICATION_RETRY y SDK_RETRY con enlace al anterior autorizado. Permiso
      UUID por intento; revisión CAS de operación compite con puerta OPEN→REVOKED.
      Revocar cierra declaración/intención/permisos futuros; no borra los previos.
      Repetir/releer un permiso nunca concede otro envío. Acknowledgement perdido
      conserva posibilidad de envío aunque no exista registro posterior.
- [x] Respuestas UNKNOWN/ACKNOWLEDGED y observaciones MATCH/ABSENT/CONFLICT
      append-only, admisibles después de revocar. MATCH liga procedencia/digest/
      revisión pero no cierra todos los intentos ni prueba retención. Resumen
      INCOMPLETE/NOT_ASSESSED sin canCommit/remoteClosed/recuperable. Modelo
      determinista sin reloj/TTL/I/O, cambios de entradas o evidencia clínica.
- [x] Pruebas de seis intercalados CAS, dos autorizadores, reply de autorización/
      revocación perdida, permisos previos/enviables después de revocar, retries
      separados y 5040 permutaciones FINITAS de siete acciones con dos efectos.
      Alcance: referencia en memoria y store simulado; no prueba un CAS Mongo
      implementado, instrumentación del SDK o fin remoto. Fixtures sin conexión.
- [x] Contrato anterior/nuevo, funcionalidades, ajustes, integración/errores y
      compatibilidad/riesgos centralizados en
      [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md),
      subbloque 30. Mapa/estrategia/auditoría/coordinación/journal/inventario actualizados.

Pruebas y resultados:

- `npm run build`: correcto, repetido después de fijar bucket en la definición.
- `npm exec -- eslint` de los cinco TypeScript nuevos: correcto en estado final.
  Prettier aplicado solo a esos archivos. Corregido lint de regex con NUL literal.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **89 suites/1292 pruebas aprobadas**, 54.177 s; dos suites nuevas/68 pruebas
  frente a 87/1224 de la base. La exploración de 5040 órdenes es UN caso dentro
  de ese total, no 5040 pruebas adicionales. Primera regresión 89/1289 aprobada;
  se repitió completa tras añadir bucket/hash y tres casos de destino inválido.
- Primer intento focalizado: EPERM al renombrar caché Jest en sandbox, cero
  pruebas ejecutadas; repetición fuera autorizada: 64 correctas/1 expectativa
  incorrecta (la referencia opaca `bad` sí es válida). Se corrigió el fixture
  negativo a `:bad`, sin restringir referencias válidas para hacer pasar la prueba.
  Las regresiones posteriores citadas quedaron completamente correctas.
- Aviso Node20/AWS SDK heredado no bloqueante; runtime/dependencias conservados.
  No se ejecutó ni se declara verde la suite global: ocho suites heredadas con
  fallos ajenos permanecen como deuda separada.
- `git diff --check`: correcto; seis archivos nuevos comprobados también sin
  espacios finales. Comprobados 182 enlaces locales en los nueve documentos
  afectados (57 destinos distintos), cero enlaces rotos.

Compatibilidad y limitaciones:

- Sin cambios de ejecución/HTTP/DTO/URLs/éxitos/errores, incluido PUT animal
  primitivo, módulos/providers, schemas/índices/TTL/backfill o dependencias.
  Flutter sin ajustes nuevos; modelo/comandos/revisiones son privados del backend.
  No se modifica medicina/IA/BDA, clínica/extracción/códigos/acceptedAt/48 h,
  nameHistory (nombres), permisos, tokens/reservas/journals o recuperación previa.
- Modelo puro del contrato, NO ledger persistido ni dispatcher. No protege
  solicitudes AWS actuales. En particular, permiso concedido antes de revocar
  puede producir envío posterior: el modelo lo retiene como riesgo, no afirma
  bloquearlo ni autoriza recuperar por ausencia de envío/antigüedad/error.
- Sin Mongo/S3/AWS/Docker reales, arranque de AppModule, migraciones, índices
  reales, borrados, cambios IAM, despliegues, commits o push. Sin nuevos tests
  de integración preparados/ejecutados o evidencia de retención/corte estable.
  Guarda inicial y preparaciones V1 intactas; transferencia completa deshabilitada.

Siguiente paso concreto: implementar persistencia interna separada de puerta,
efectos/intentos y evidencia, con índices/validación de hidratación, CAS común y
transacciones snapshot/primary/majority; ligar inicio/cierre con journal/control
e impedir recreación tardía de puerta revocada. Probar rollback, dos instancias,
snapshot obsoleto y acknowledgements inciertos con dobles, SIN dispatch ni
conexiones reales. Preparar/autorizar ensayos Mongo reales por separado. Después
elegir/verificar instrumentación por cada envío físico (incluidos retries SDK/
middleware/handler) y enlazar identidad a callers antes de cualquier dispatch.
Cobertura PUT/legacy/migración/borrados/BDA/histórico/staging, aislamiento/retención
y llamador/commit conjunto siguen pendientes; no asumir garantías por el modelo.

### Subbloque 31: persistencia transaccional interna de permisos de promoción

2026-10-26. Rama `codex/animal-transfer-planning`, árbol limpio y HEAD `ad5bd4a`
(`feat(animal-transfers): model media promotion effect authorization`) comprobados
al retomar tras la subida del usuario. Anterior `4909732`; últimos cinco commits
revisados, sin fetch, descarte de cambios o commit/push del agente.

Trabajo terminado:

- [x] Contrato registrado antes de implementar en
      [animal-media-promotion-persistence.md](./animal-media-promotion-persistence.md).
      Puerto MediaPromotionPersistence: open/apply/revoke/read por selección
      interna de operación/instancia/animal y revisiones explícitas. Sin caller
      HTTP/operativo, jobs, integración a AnimalMediaUploads o dispatch AWS.
- [x] Colección declarada animal_media_promotion_records, protocolo
      MEDIA_PROMOTION_ROWS_V1. Filas GATE/EFFECT/ATTEMPT/RESPONSE/OBSERVATION, sin
      arrays crecientes de intentos/evidencia. Identidad global única mediante
      id e identityIds (1–2 UUIDs), índices parciales por recurso/ordinal y lectura
      por operación/kind/id. Sin TTL/reciclaje/upsert/backfill. Nada creado en Mongo.
- [x] Hidratación con allowlists, protocolo/scope/UUID/contadores seguros/hash/
      definición/pin/bucket y vínculos padre/último intento/ordinal. Rechaza
      corrupción y ausencias incompatibles; no normaliza para avanzar. Declarar
      relee ticket por uploadId en sesión, no acepta definición de ticket externa.
      Reutiliza las guardas puras con vista acotada; ordinal persistido desde
      contador/último intento real. Índices cubren unicidad entre filas, pendiente
      validación real. Comandos clonados al entrar para impedir retarget durante I/O.
- [x] MongoMediaPromotionPersistence usa transacciones snapshot/primary/majority
      cortas y secuenciales, sin I/O AWS ni resultados reutilizados de callbacks
      abortados/reintentados. CAS común de puerta junto a cada fila. Abrir/declarar/
      intentar/autorizar cercan journal OPEN/MAY_RUN/claim ACQUIRED y control del
      mismo dueño/versión/token/instancia sin reserva. Campo mediaPromotionRevision
      opcional en journal/control, CAS de ausencia distinto de cero, sin default
      o índice allí; corrupción/agotamiento falla cerrado. No cambia claims,
      reservas, ventanas, resultados/timestamps de callback o criterios de recuperación.
- [x] Revocación con revisión exacta cierra registro/permisos futuros. Sin puerta,
      expectedRevision ausente explícito crea directamente tombstone REVOKED con
      requestId/operatorId/evidenceRef y fence del journal. Admite vínculo válido
      antes de MAY_RUN o tras cierre local SOLO para denegar permisos futuros;
      no atribuye ejecución/NOT_INVOKED ni retira tokens. Tombstone gana frente a
      apertura tardía; apertura ganadora exige al revocador releer revisión.
      Puertas existentes nunca se adoptan ni reabren al repetir apertura.
- [x] Marca mediaPromotionProtocol=MEDIA_PROMOTION_ROWS_V1 opcional, sin default,
      declarada ÚNICAMENTE al crear el journal inicial de confirmación ordinaria
      de un animal y sin emisión URL. Crear rechaza fence prellenado o marca/tipo/
      scope incompatibles. Abrir/revocar no retroadapta journals anteriores aunque
      estén MAY_RUN/ACQUIRED. Coordinador actual aún no emite la marca: integración
      explícita pendiente, sin adopción de operaciones previas o ampliación de recuperación.
- [x] Lecturas acotadas por ID en transacción coherente, salida local
      INCOMPLETE/NOT_ASSESSED sin permiso nuevo. Respuestas/observaciones son
      append-only, también después de revocar; ningún ACK/MATCH/ABSENT descarga
      autorizaciones previas. Respuesta de commit perdida puede dejar TODO
      confirmado; consultar mismos IDs, no reenviar o recuperar por error/edad.
- [x] MediaPromotionPersistenceModule explícito exporta el puerto; NO importado
      por AppModule/AnimalMediaModule. Schema nuevo con autoCreate/autoIndex false,
      minimize false y strict throw. Wiring probado con modelos simulados;
      serialización Mongoose desconectada, sin URI/connect/init. Callers actuales
      no respetan la puerta nueva todavía y no ganan garantías por este bloque.
- [x] Compatibilidad centralizada en
      [frontend-animal-transfer-foundations.md](./frontend-animal-transfer-foundations.md),
      subbloque 31; mapa/estrategia/modelo/journal/coordinación/inventario/auditoría
      actualizados. Separados contrato implementado, objetivo aprobado y pendientes.

Validación y resultados exactos:

- `npm run build`: correcto, repetido tras snapshot de comando y marca de opt-in.
- ESLint de los once TypeScript nuevos/modificados: correcto; repetido en los
  archivos de ajustes finales, correcto. Prettier aplicado solo a archivos del bloque.
- `npm run test:integration:animal-writes:check`: correcto, SOLO compilación de
  arneses existentes; no se activó opt-in ni ejecutó integración Mongo nueva/vieja.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **91 suites/1362 pruebas aprobadas**, 29.801 s. Dos suites nuevas/70 pruebas
  frente a 89/1292 de la base: 66 de adaptador y cuatro de módulo/schema. Incluye
  las 68 pruebas del modelo anterior; no sumar sus 5040 permutaciones aparte.
  Regresiones previas 91/1357 y 91/1358 aprobadas; repetidas después de snapshot
  de comando y marca de opt-in. Ocho suites globales heredadas siguen como deuda separada;
  no se ejecutó ni se declara verde la suite global.
- Nuevos casos: rollback de fences/fila/último puntero/CAS final; dos instancias,
  snapshot obsoleto, apertura contra tombstone y permiso contra revocación en
  ambos órdenes; cierre real del adaptador de journal dentro del doble frente a
  apertura/permiso, pérdida de token/reserva; replies perdidas tras commits del
  doble (sin simular paquetes/UnknownTransactionCommitResult); audit/ID/recurso
  duplicado, retries/ordinales y consultas acotadas, datos corruptos, contadores
  ausentes/cero/agotados, conexión ajena, evidencia tardía y cero defaults/TTL.
- Intento focalizado en sandbox: EPERM de caché Jest y error de tipado del helper
  de prueba, sin casos ejecutados. Repetido fuera con autorización. Durante las
  focalizadas se corrigieron tres expectativas nuevas (writer competidor sin
  sesión y mensaje de reutilización) y tipado de inspección de schemas/wiring;
  sin relajar guardas o cambiar contratos exitosos. Aviso Node20/AWS SDK heredado
  no bloqueante; runtime/dependencias intactos.
- Al incorporar la marca, una pasada terminó con 90 suites/1358 casos correctos
  y la suite de wiring sin ejecutar por un elemento SchemaType colocado en la
  lista de nombres del test. Corregido solo ese test; repetición FINAL 91/1362
  completamente correcta. No se presenta la pasada parcial como verde.
- `git diff --check`: correcto. Ocho archivos nuevos comprobados también sin
  espacios finales; 201 enlaces locales revisados en los diez documentos afectados,
  64 destinos distintos y cero enlaces rotos.

Compatibilidad y limitaciones:

- HTTP/DTO/URLs/cuerpos/éxitos/errores, incluido PUT animal primitivo, conservados.
  Sin consultas nuevas al arranque/CRUD/polling ni ajustes Flutter. Sí hay schema
  técnico opcional e índices nuevos declarados para el módulo aislado; no se afirma
  ausencia de impacto solo porque JSON público sea idéntico. Rollout, instalación
  explícita de colección/índices y compatibilidad de TODOS los callers pendientes.
- Sin Mongo/S3/AWS/Docker reales, migraciones, índices reales, borrados, cambios
  IAM, despliegues, commits o push. Simulador optimista usa revisión global gruesa;
  no acredita conflictos por documento, mayoría/índices/failover Mongo reales o
  transporte AWS. No resuelve edición administrativa/restauración/borrado fuera
  del protocolo ni comprueba recursivamente toda la cadena de intentos al leer.
- No hay ledger remoto completo, SDK instrumentado, autenticación/autorización
  operativa, retención/aislamiento, cierre S3 o commit de negocio. Permiso concedido
  puede enviar tarde tras revocación. Ticket/sellado/borrados concurrentes de los
  callers antiguos necesitan cobertura antes de conectar dispatch. No recuperar
  legacy/MAY_RUN por error/edad/ausencia de envío. Guarda inicial/V1 intactas;
  transferencia completa deshabilitada y decisiones funcionales abiertas intactas.

Siguiente paso concreto: preparar arnés Mongo OPT-IN dedicado a este protocolo,
con dos clientes, índices reales SOLO en base desechable, transacciones/rollback,
tombstone/apertura, permiso/revocación/cierre y respuestas ocultadas tras commit.
Reutilizar aislamiento/guardas de arneses existentes sin ampliar sus allowlists;
comando/opt-in/namespace propios. Compilar, verificar guardas y descubrimiento SIN
conexiones. Ejecución real requiere autorización expresa posterior del entorno.
Sembrar journals con opt-in desde create inicial y progresar por su protocolo;
no agregar la marca retroactivamente a fixtures MAY_RUN para evitar las guardas.
Después enlazar identidad a callers/instrumentar cada envío físico/retry y cubrir
retención/aislamiento/otros writers antes de corte estable y commit conjunto.

### Subbloque 32: arnés Mongo opt-in de promociones preparado sin conexión

Base comprobada: `ede7627` (`feat(animal-transfers): persist media promotion
authorizations`), rama `codex/animal-transfer-planning`, árbol limpio. Anteriores
`ad5bd4a`, `4909732`, `96e05eb`. Sin fetch, commit o push del agente.

Trabajo terminado:

- [x] Comando/configuración/globalSetup propios para persistencia de promociones,
      opt-in y URI MEDIA_PROMOTION_MONGO_TESTS/MEDIA_PROMOTION_MONGO_TEST_URI.
      El comando de check compila todos los arneses mediante el tsconfig existente.
      No forma parte de npm test ni amplía las suites de los comandos anteriores.
- [x] Fixture de dos clientes, base aleatoria propia por caso y allowlist cerrada
      de marker/control/journal/upload/filas de promoción. Reutiliza parser,
      conexión/monitor/drenaje/limpieza de soporte anterior; sus allowlists intactas.
      Solo estrecha a `{connection}` el requisito de entrada del helper compartido
      de pérdida de respuesta; implementación existente sin cambios.
- [x] Siembra opt-in desde create NOT_STARTED, INTENT, adquisición transaccional
      y permiso de callback; no adopta/retromarca MAY_RUN. Tickets/pins sintéticos
      creados por repositorio; sin cliente S3, URL o AppModule.
- [x] **26 escenarios Mongo preparados, NO ejecutados**: índices declarados/
      unicidad, foto/diario y evidencia tardía, rollback de tres etapas, apertura/
      tombstone y permiso/revocación/cierre en ambos órdenes, token retirado,
      snapshot de solo lectura antiguo, cuatro respuestas de aplicación ocultadas
      después de commit confirmado, tombstone previo a permiso, rechazo de journal
      sin marca y retries aplicación/SDK separados. Barreras de un uso, no sleeps.
- [x] Contrato, entorno, límites, lista de escenarios y siguiente paso en
      [animal-media-promotion-mongo-integration.md](./animal-media-promotion-mongo-integration.md).
      Impacto central en frontend-animal-transfer-foundations.md; mapa, estrategia,
      persistencia/modelo, inventario y auditoría de corte actualizados.

Validación y resultados exactos:

- `npm run build`: correcto.
- `npm run test:integration:media-promotion:check`: correcto, SOLO compilación
  del arnés nuevo y anteriores. Primer intento detectó tipos Mongoose/UUID/unión
  de promesas en soporte nuevo; corregidos sin tocar código de producción.
- ESLint de los siete TypeScript nuevos/modificados: correcto. Prettier aplicado
  solo a archivos del bloque; sin nuevas dependencias.
- Focalizada de guardas nuevas: **1 suite/36 pruebas aprobadas**, 5.387 s.
  Primer intento en sandbox falló por EPERM al renombrar caché Jest, cero casos;
  repetición y regresión fuera del sandbox con autorización. No infraestructura.
- `--listTests` de los cuatro comandos de integración: una suite distinta por
  comando, todas separadas del descubrimiento ordinario de npm test.
- Nuevo comando con opt-in forzado a 0: rechazo esperado de globalSetup antes
  de conectar, **npm exit 1** comprobado; wrapper de verificación exit 0. Variable
  restaurada en finally. No se ejecutó ningún caso Mongo nuevo o anterior.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
  **92 suites/1398 pruebas aprobadas**, 30.928 s; frente a 91/1362 de la base,
  una suite/36 pruebas nuevas sin conexión. Los 26 escenarios preparados NO se
  suman a ese resultado. Ocho suites globales heredadas siguen como deuda separada;
  no se ejecutó ni se declara verde la suite global. Aviso Node20/AWS SDK heredado
  no bloqueante; runtime/dependencias intactos.
- `git diff --check`: correcto. Ocho archivos nuevos revisados sin espacios
  finales; 192 enlaces locales en nueve documentos afectados, 71 destinos únicos
  y cero enlaces rotos. HEAD sigue en `ede7627`; src sin modificaciones.

Compatibilidad y limitaciones:

- Sin modificaciones de src, módulos/HTTP/DTO/cuerpos/URLs/éxitos/errores, incluido
  PUT animal primitivo. Sin consultas/latencias nuevas ni cambios de schema de
  producción o ajustes Flutter. Comandos de desarrollo nuevos sí tienen capacidad
  explícita de crear índices/colecciones y limpiar SU namespace al autorizar ejecución.
- Sin Mongo/S3/AWS/Docker reales, índices/colecciones/borrados reales, migraciones,
  IAM, despliegue, commit o push. Preparar/compilar no verifica transacciones,
  índices/mayoría/failover ni duraciones del arnés en una topología real.
- No dispatch/ledger completo/cierre S3, permisos públicos, aceptación, retención
  o commit de negocio. Respuesta perdida inyectada será de aplicación DESPUÉS de
  commit reconocido, no fallo de red/UnknownTransactionCommitResult. SDK_RETRY
  solo etiqueta datos sintéticos; no instrumenta SDK. Guarda inicial/V1 intactas;
  transferencia deshabilitada, recuperación y decisiones funcionales sin cambios.

Siguiente paso concreto: ejecutar los 26 casos en un replica set local desechable
SOLO tras autorización específica del entorno; comprobar puerto/topología/versiones
y registrar resultados exactos/limpieza de cada namespace. No activar opt-in o
arrancar infraestructura automáticamente. Después enlazar identidad a callers y
verificar TODOS los envíos/retries antes de dispatch; ticket/sellado concurrente,
otros escritores, cobertura/aislamiento/retención y corte estable siguen pendientes.

### Preparación del siguiente ensayo: revisión y entorno propuesto, ejecución pendiente

2026-10-26 (America/Bogota). Git comprobado antes de actuar: árbol limpio,
rama `codex/animal-transfer-planning`, HEAD y referencia origin en `9ca8456`;
anteriores `ede7627` y `ad5bd4a`, últimos seis commits revisados. Sin fetch.
Esta preparación documental NO cierra la validación Mongo del siguiente subbloque.

Cierre documental retomado el 2026-10-27: misma rama y HEAD `9ca8456`; conservados
los cuatro documentos modificados y el procedimiento nuevo de esta preparación.
Las lecturas OS y pruebas siguientes son las realizadas en la revisión previa,
no una nueva observación del entorno ni una nueva ejecución de esas suites.

Trabajo terminado:

- [x] Revisión de suite/fixture/parser/opt-in/barreras/monitor/drenaje/limpieza,
      schema de promociones y adaptador transaccional. Sin cambio de código
      identificado como necesario antes de ejecutar; validación real pendiente.
- [x] Entorno concreto y operaciones a autorizar documentados en
      [animal-media-promotion-mongo-runbook.md](./animal-media-promotion-mongo-runbook.md):
      contenedor propio, digest fijado/--pull never, un miembro, puerto loopback
      27018, tmpfs sin datos existentes, límites, restauración de variables,
      inventario exacto de namespaces y limpieza por identidad verificada.
- [x] Lectura OS autorizada: mongod PID 6296 en 127.0.0.1:27017, excluido del
      ensayo; 27018/27019 sin listener observado, Docker Desktop/backend activos.
      Sin contactar a Docker/Mongo; contexto/versión del engine/caché pendientes.
      Node 20.18.0, npm 11.0.0, Mongoose 8.21.0 y driver 6.20.0 comprobados.
- [x] Impacto funcional/operativo, contrato anterior/nuevo, integración/errores,
      compatibilidad y riesgos centralizados en la guía frontend. Mapa y documento
      del arnés enlazan el procedimiento pendiente.

Validación y resultados exactos:

- `npm run test:integration:media-promotion:check`: correcto, solo compilación.
- `npm test -- --runInBand --runTestsByPath test/animal-transfer/infrastructure/media-promotion-mongo-safety.spec.ts test/animal-transfer/infrastructure/local-mongo-test-safety.spec.ts test/animal-transfer/infrastructure/archive-evidence-mongo-safety.spec.ts test/animal-transfer/infrastructure/archive-projection-mongo-safety.spec.ts`:
      **4 suites/95 pruebas aprobadas**, 3.399 s, sin conexión. Primer intento
      falló por EPERM de caché Jest, cero casos; repetición fuera autorizada.
- `npm run test:integration:media-promotion -- --listTests`: una suite dedicada,
      sin ejecutar casos ni globalSetup. Los 26 casos Mongo siguen pendientes.
- Lectura inicial de puertos denegada por sandbox; repetición autorizada solo de
      lectura OS. No fue autorización para operaciones Docker/Mongo.
- Build/ESLint/regresión de negocio no repetidos: cambios solo documentales.
      Resultado 92/1398 del bloque 32 es previo; ocho suites globales heredadas
      siguen como deuda separada. No se afirma suite global verde.
- Cierre del 2026-10-27: `git diff --check` correcto; 115 enlaces locales en los
      cinco documentos afectados, cero rotos y sin espacios finales, incluido el
      archivo nuevo. Diff de src/test/package.json/package-lock.json vacío.

Compatibilidad/límites: sin cambios de src/tests/runtime/HTTP/DTO/URLs/éxitos/
errores (incluido PUT animal primitivo), schemas, dependencias o grafo. Sin
operaciones reales Mongo/S3/AWS/Docker, migraciones, despliegues, commit o push.
Transferencia completa deshabilitada; guarda inicial/V1, recuperación previa al
permiso, objetivo de copia exacta/independiente y decisiones pendientes intactos.
La propuesta de ensayo de un nodo no demuestra cierre remoto ni commit de negocio.

Siguiente paso concreto: obtener autorización específica para inspeccionar Docker
local y crear/ejecutar/limpiar el entorno descrito, revalidar imagen/nombre/puerto/
topología, ejecutar los 26 escenarios y registrar resultados y limpieza exactos.
Si falta la imagen local o cambian los parámetros, presentar la diferencia;
no descargar, reutilizar el mongod existente o conectar Atlas automáticamente.
Después enlazar identidad a callers y verificar cada envío/retry antes de dispatch.

### Subbloque 33: validación real de persistencia de promociones

2026-10-27 (America/Bogota), base `0e928fd`, rama esperada y árbol limpio,
HEAD/referencia origin coincidentes y últimos commits comprobados. Usuario
autorizó expresamente inspección/creación/ejecución/limpieza del entorno local.
Sin fetch, commit o push del agente.

Trabajo terminado:

- [x] Docker local desktop-linux/named pipe comprobado; motor inicialmente apagado.
      Inicio de Docker Desktop solicitado y autorizado por separado. Engine 28.3.2,
      imagen local fijada por digest/--pull never, sin descarga. Contenedor propio
      en 127.0.0.1:27018, sin binds/volúmenes existentes, tmpfs y límites verificados.
      MongoDB 8.0.34, FCV 8.0, replica set animalrecord_promotion_test de un miembro
      primary/sesiones 30 min. Mongo existente 27017 del host excluido.
- [x] Dos ejecuciones del arnés real. Primera: 25/26 aprobadas, 22.851 s, npm exit 1.
      Una expectativa del test confundía ConflictError con InvalidArgumentError:
      al reintentar tras el cierre ganador, la guarda ve THREW y deniega el permiso.
      Se corrigió solo el test (clase/mensaje existentes) y se añadió comparación
      del estado completo con el cierre ganador. Sin relajar guardas o tocar src.
- [x] Segunda ejecución: **1 suite/26 pruebas aprobadas**, **9.077 s**, npm exit 0.
      Índices/queries/transacciones/carreras/rollback reales; dos clientes en un
      mismo Jest. Conservación de permisos y rechazo de nuevos tras cierre/revocación.
      Pins S3/SDK_RETRY sintéticos y error de aplicación después de commit reconocido.
- [x] Limpieza de 26 bases del primer intento y luego 52 nombres exactos combinados
      comprobada con listDatabases filtrado, remaining=[]. Contenedor revalidado
      por ID/imagen/etiquetas/aislamiento y detenido solo por ese ID; --rm retiró
      contenedor/tmpfs. Ausencia por ID y puerto 27018 libre comprobados. 27017 y
      PostgreSQL ajeno conservados; Docker Desktop e imagen permanecen disponibles.
- [x] Registro completo de entorno, error, corrección, resultados e inventario
      exacto en [animal-media-promotion-mongo-validation.md](./animal-media-promotion-mongo-validation.md).
      Guía frontend central actualizada junto con mapa, estrategia y documentos
      afectados; notas previas de preparación conservan su alcance histórico.

Validación:

- `npm run test:integration:media-promotion`: resultados de ambos intentos arriba.
- `npm run test:integration:media-promotion:check` y `npm run build`: correctos.
- ESLint de la única suite TypeScript modificada: correcto tras ajustar salto de
      línea de Prettier, sin cambio semántico posterior al ensayo.
- `npm test -- --runInBand --runTestsByPath test/animal-transfer/infrastructure/mongo-media-promotion-persistence.spec.ts`:
      **1 suite/66 pruebas aprobadas**, 3.373 s, con dobles/sin conexión,
      resultado separado de los 26 escenarios Mongo.
- `git diff --check`: correcto; 213 enlaces locales en once documentos afectados,
      cero rotos y sin espacios finales, incluido el documento nuevo. Diff de
      src/package.json/package-lock.json vacío.
- Regresión amplia de negocio no repetida: sin cambio de producción, solo test
      opt-in y documentación. Las 92/1398 del bloque 32 siguen siendo previas;
      ocho suites globales heredadas permanecen como deuda, sin afirmar verde global.

Compatibilidad: HTTP/DTO/URLs/cuerpos/éxitos/errores (PUT animal primitivo incluido),
schemas/índices de aplicación/dependencias/grafo intactos. Índices creados solo
en bases desechables. Sin dispatch/caller nuevo, AWS/S3/Atlas reales, migraciones
de aplicación, despliegue, commit o push. Un miembro no demuestra replicación,
failover/red/UnknownTransactionCommitResult, retención o corte estable. Se conservan
coverage INCOMPLETE/remoteEffects NOT_ASSESSED, guarda inicial/V1 y recuperación
previa al permiso. Transferencia deshabilitada; objetivo aprobado y decisiones
pendientes intactos.

Siguiente paso concreto: definir/enlazar identidad operación/instancia a callers
ordinarios foto/diario con opt-in desde create inicial, sin adoptar legacy/MAY_RUN;
verificar TODOS los envíos físicos/retries/middleware/handler con transporte falso
antes de integrar dispatch. Ticket/sellado concurrente, otros escritores, cobertura,
aislamiento/retención, autorizador de corte estable y commit de negocio pendientes.
Otros ensayos reales requieren autorización específica de su entorno.

### Subbloque 34: enlace interno de identidad a confirmaciones foto/diario

2026-10-27. Base `5500a68`, rama `codex/animal-transfer-planning`, árbol limpio,
HEAD/referencia origin coincidentes y últimos cinco commits comprobados al retomar.
Sin fetch ni descarte de cambios. Contrato registrado antes de implementar:
[animal-media-confirmation-context.md](./animal-media-confirmation-context.md).

Trabajo terminado:

- [x] Contexto interno readonly/congelado: operación, instancia, animal, dueño,
      versión adquirida y kind; copia/valida UUID canónico, versión segura,
      allowlist sin payload y scope/tipo. No es capacidad de envío/fence actual.
- [x] AnimalWriteCoordinator permite opt-in explícito solo en PROFILE_CONFIRM/
      ATTACHMENT_CONFIRM de un animal sin URL. Declara la marca existente al crear
      NOT_STARTED, nunca la agrega a MAY_RUN previo. Solo entrega contexto después
      de adquisición/permiso reconocidos; captura opciones/versión antes de I/O.
      Otros callbacks conservan invocación sin argumentos. Error/ack incierto
      previo no entrega contexto ni ejecuta callback; no amplía recuperación.
- [x] Controllers foto/adjuntos lo propagan a casos de uso/manager y
      AnimalMediaUploads.confirm, incluida reconfirmación idéntica. Validación
      local de animal/dueño/tipo antes de confirmar medios/escribir negocio.
      Contexto copiado antes de esperar lookup; sin DTO/HTTP/log o ticket nuevo.
- [x] Callers directos sin contexto conservan compatibilidad. Un journal marcado
      puede terminar sin ticket, legacy o sellado: la marca solo declara
      elegibilidad para el puerto, no efectos/envíos cubiertos. No se enlaza
      LegacyAnimalMediaCopier ni se le inventa journal HTTP. Sin adopción/backfill.
- [x] Persistencia de efectos fuera del grafo; sin open/apply/revoke desde callers,
      dispatcher, SDK/retries configurados o nuevas consultas. El protocolo S3
      vigente no gana garantías nuevas. Impacto centralizado en guía frontend;
      mapa/estrategia/coordinación/journal/modelo/persistencia/auditoría actualizados.

Validación y resultados exactos:

- `npm run build`: correcto. Primer intento detectó inferencia del spread de dos
      argumentos opcionales del diario; corregido, repetición aprobada.
- `npm run test:integration:media-promotion:check`: correcto; solo compilación
      de todos los arneses. Ningún escenario Mongo ejecutado en este bloque.
- `npm exec -- eslint` de nueve TypeScript nuevos/modificados: correcto en estado
      final. Prettier aplicado solo a ellos. Primer lint detectó tipos de mocks,
      referencia de métodos y formato de tests, corregidos sin relajar guardas.
- Focalizada: 5 suites/103 pruebas aprobadas, 6.371 s. Primera pasada parcial:
      suite nueva sin ejecutar por tipo literal ampliado y un caso HTTP fallido
      por comparar undefined no serializable; tres suites previas correctas.
      Corregidos tipos/expectativa de tests; repetición final completamente verde.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **93 suites/1423 pruebas aprobadas**, **37.618 s**. 25 nuevas frente a
      92/1398: una suite/23 casos de contexto y dos HTTP. Incluye fallos inciertos,
      permisos no reconocidos, validaciones, captura contra retarget, identidad
      por operación, propagación foto/diario/idéntica y compatibilidad de cuerpos.
      No es prueba de Mongo ni transporte/retries físicos. Aviso Node20/AWS SDK
      heredado no bloqueante; ocho suites globales heredadas siguen como deuda,
      no reevaluadas aquí ni declaradas verdes. Pruebas fuera del sandbox por
      EPERM de caché Jest conocido; sin infraestructura real.
- `git diff --check`: correcto; 224 enlaces locales comprobados en diez documentos
      afectados, cero rotos. Archivos nuevos de contrato/dominio/test también
      comprobados sin espacios finales; sin cambios de dependencias.

Compatibilidad: rutas/DTO/URLs/cuerpos/éxitos/errores actuales, incluido PUT animal
primitivo, conservados. Nuevos rechazos internos de wiring inválido, no permisos
públicos ni ajustes Flutter. Marca opcional existente ahora emitida por dos callers;
sin nuevos campos/schema/índices/TTL/migraciones/dependencias/providers/consultas.
Sin cambios de medicina/IA/clínica/códigos/acceptedAt/48 h o nameHistory (nombres).
Guarda inicial/V1, recuperación previa y decisiones funcionales abiertas intactas.
Transferencia completa deshabilitada; coverage INCOMPLETE/remoteEffects NOT_ASSESSED.
Sin Mongo/S3/AWS/Docker reales, despliegue, commit o push.

Siguiente bloque concreto: comprobar con request handler falso del SDK instalado
cada envío físico/retry/redirect/middleware/handler antes de instrumentar/conectar
permisos de dispatch por intento. No usar un contexto retenido o una autorización
leída como permiso de reenvío. Integración persistencia/dispatch, ticket/sellado
concurrente, otros writers/legacy, cobertura/aislamiento/retención, corte estable y
commit de negocio siguen pendientes.

### Subbloque 35: ensayos SDK de transporte de promociones sin red

2026-10-27, base `d6a184e`, rama `codex/animal-transfer-planning`, árbol limpio,
HEAD/referencia origin coincidentes y últimos cinco commits comprobados. Sin
fetch o descarte de cambios. Contrato documentado antes de los tests en
[animal-media-promotion-transport.md](./animal-media-promotion-transport.md).

Trabajo terminado:

- [x] Fixture de S3Client real con handler/respuestas HTTP sintéticos. No stub de
      client.send. Firma/serialización/middleware/retry/deserialización reales;
      creds/region/config explícitos de test y backoff cero para rapidez, sin
      cambiar producción. Guarda net.Socket.connect exige cero conexiones por caso.
- [x] Resolución desde el cliente instalado: client-s3 3.1003.0, copia anidada de
      middleware-sdk-s3 3.972.18, middleware-retry 4.4.39, node-http-handler 4.9.7,
      util-retry 4.2.11. Inspeccionado código local realmente cargado; sin registry,
      actualización o instalación. Las versiones/configuraciones futuras requieren
      revalidación. Es evidencia local, no garantía de todos los entornos.
- [x] 28 escenarios: condiciones/origen/versionId, 503/200-Error/reset/timeout,
      200 vacío, 412/403, límites 1/3, redirect habilitado/deshabilitado, middleware
      de reenvío, retry de aplicación, handler duplicador, denegación/permiso
      sintético perdido, revocación antes de retry/redirect y pausa tras permiso;
      adaptador real promote/reconciliación/fallo incierto; cadena SDK→Node handler
      →https.request falso y tres casos aislados del Node handler. Sin sockets.
- [x] Hallazgos comprobados: maxAttempts=1 con redirect habilitado puede generar
      dos llamadas al handler y metadata.attempts=1; tampoco limita un middleware
      que llame next dos veces ni los internos de un handler arbitrario. HTTP 200
      con Error se reintenta en el caso SlowDown; HTTP 200 vacío arroja InternalError
      sin retry en esta versión/configuración. Ninguno prueba rollback remoto.
- [x] Punto candidato elegido: wrapper debajo de middleware/retry/redirect, con
      handler subyacente controlado/no reenvío interno. Probes sintéticos muestran
      por qué debe obtener permiso por delegación y conservar riesgo de permisos
      ya concedidos; NO usan MediaPromotionPersistence ni son permisos reales.
      Sin wrapper de producción o dispatch conectado. Impacto central frontend,
      mapa/estrategia/modelo/persistencia/contexto/auditoría actualizados.

Validación exacta:

- Focalizada final: **1 suite/28 pruebas aprobadas**, **5.648 s**.
      Primera versión de 25 casos pasó (5.814 s). Lint detectó imports require y
      parámetro sin uso; cambio a default imports falló en setup de 28 casos por
      CommonJS sin esModuleInterop. Corregido a namespace imports; siguiente
      pasada 27/28 por expectativa de retry incorrecta ante 200 vacío. Corregida
      expectativa al comportamiento real, sin cambiar SDK/producción; final verde.
- ESLint de dos TypeScript nuevos: correcto en estado final. Prettier solo en ellos.
- `npm run build` y `npm run test:integration:media-promotion:check`: correctos;
      check solo compila arneses, no conecta o ejecuta escenarios Mongo.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **94 suites/1451 pruebas aprobadas**, **50.224 s**, frente a 93/1423; incluye
      las 28 nuevas. Verifica también restauración de mocks en la regresión. Ocho
      suites globales heredadas siguen como deuda, sin afirmar verde global.
      Aviso Node20/AWS SDK heredado no bloqueante, sin cambio de runtime/deps.
      Pruebas fuera del sandbox por EPERM de caché Jest conocido; cero red real.
- `git diff --check`: correcto; 208 enlaces locales comprobados en nueve documentos
      afectados, cero rotos; sin espacios finales, incluidos tres archivos nuevos.
      Diff de src/package.json/package-lock.json vacío.

Compatibilidad: sin cambios de src/runtime/handlers/SDK configurado, módulos,
HTTP/DTO/URLs/éxitos/errores (PUT animal primitivo incluido), schemas/índices o
dependencias. Sin Mongo/S3/AWS/Docker reales, migraciones, despliegue, commit o
push. No .env/AppModule/servidor local; queries/reintentos modelados no prueban
provider, proxies/TLS, custom agents/HTTP2/browser, persistencia durable o corte
estable. coverage INCOMPLETE/remoteEffects NOT_ASSESSED, recuperación previa,
guarda inicial/V1, objetivo aprobado y decisiones pendientes conservados.
Transferencia completa deshabilitada. Los 26 escenarios Mongo previos no repetidos.

Siguiente paso concreto: wrapper INTERNO de request handler para un efecto
ordinario fijo, con intención/dispatcher/permiso distintos por cada delegación,
comparación request/definición y errores de permiso distintos de errores S3
reintentables. Probar con puerto simulado/transporte falso denegación, permiso
perdido, retry/redirect, pausa tras permiso y fallo al registrar respuesta. Mantener
fuera de callers actuales hasta cubrir ticket/sellado concurrente y enlace exacto.
Ledger global, otros writers/legacy, retención/aislamiento/corte estable y commit
de negocio continúan pendientes; no recuperar MAY_RUN/legacy por error o edad.

### Subbloque 36: dispatcher interno de promoción por efecto

2026-10-27, base `29c7ff9`, rama `codex/animal-transfer-planning`, árbol limpio,
HEAD/referencia origin coincidentes y últimos cuatro commits comprobados. Sin
fetch o descarte. Contrato registrado antes del código en
[animal-media-promotion-dispatcher.md](./animal-media-promotion-dispatcher.md).

Trabajo terminado:

- [x] MediaPromotionCopyDispatcher aislado, no provider/caller Nest. Factoría
      exige efecto ordinario declarado sin intentos previos, scope/hash/IDs
      válidos y configuración backend acotada. No abre/adopta puerta ni permisos.
      Un send por instancia; no reanuda/reintenta aplicación sobre efectos previos.
- [x] S3Client y NodeHttpHandler propios, sin handlers/middleware/plugins/agents
      arbitrarios. Request copiado/congelado antes de await y comparado con fuente/
      versión/ETag/destino/condición/MIME/metadata/pin, host/región/path/query/PUT/
      HTTPS/cuerpo vacío; headers extra/duplicados se deniegan. Sin logs de payload,
      credenciales, firmas o errores crudos. Endpoints comerciales regionales
      virtual-host/path-style; otras particiones/configuraciones fuera de alcance.
- [x] Cada delegación relee evidencia local, compara contador/último intento y
      obtiene intención+autorización nuevas vía CAS/fences del puerto existente.
      INITIAL/SDK_RETRY con UUIDs separados de intento/dispatcher/permiso y padre
      inmediato. Solo reconocimiento NUEVO permite un envío; no se adopta permiso
      leído tras error. Snapshot no es fence. Sin S3 dentro de transacción Mongo.
- [x] Respuestas del handler conservadoras UNKNOWN, también tras revocar. HTTP
      200 no implica ACK de copia. Fallar autorización/registro detiene instancia
      con error local por etapa sanitizado, sin status/cause retryable del error
      Mongo; SDK no reintenta por esa causa. Resultado de transporte solo se
      propaga tras UNKNOWN reconocido. Falla de evidencia conserva permiso y
      detiene retries; stream se destruye en fallo local posterior. Cliente/handler
      cerrados al terminar. No descarga permisos ni infiere rollback/fin remoto.
- [x] Treinta y nueve pruebas nuevas con store optimista simulado + adaptador real,
      SDK/Node handler y peticiones nativas falsas. Revocación antes de permiso,
      permiso reconocido/reply pausado que todavía envía después de revocar,
      ack de intención/autorización perdido, retries/redirects por permiso propio,
      respuesta fallida/confirmada con ack perdido, CAS tardío, dos dispatchers,
      journal cerrado, retargets, fuente versionada y scope/request inmutables.
- [x] @smithy/node-http-handler=4.9.7 y @smithy/protocol-http=5.3.11 declarados
      directos en package.json; ya instalados transitivamente, mismas versiones.
      npm ls --depth=0 correcto; sin instalar/descargar/actualizar SDK. Lockfile
      local ignorado no modificado; no hay lockfile versionado en el repositorio.
- [x] Guía frontend central actualizada con contrato anterior/nuevo, integración/
      errores, compatibilidad y riesgos; mapa/estrategia/modelo/persistencia/
      contexto/ensayos/auditoría enlazan el contrato. Objetivo aprobado separado
      de dispatcher implementado y su integración/corte/negocio pendientes.

Validación exacta:

- Focalizada nueva: **1 suite/39 pruebas aprobadas**, **7.805 s**. Primera pasada
      28/28 correcta (8.417 s); ampliada con once casos de retarget/versión/copia
      durante pausa/evidencia tardía/lectura/cierre. Sin relajar guardas.
- `npm run build`: correcto, repetido tras guarda final de effectCount.
- `npm run test:integration:media-promotion:check`: correcto; solo compilación
      de todos los arneses, ningún caso Mongo ejecutado en este bloque.
- ESLint de dos TypeScript nuevos correcto; primer lint señaló import de test
      sin uso, retirado. Prettier aplicado solo a ambos archivos nuevos.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **95 suites/1490 pruebas aprobadas**, **47.751 s**, frente a 94/1451; incluye
      los 39 nuevos. Store simulado y cero sockets; no son resultados Mongo reales.
      Las ocho suites globales heredadas siguen como deuda separada; no afirmar
      suite global verde. Aviso heredado Node20/AWS SDK no bloqueante. Pruebas
      fuera del sandbox por EPERM de caché Jest conocido; sin infraestructura.
- `git diff --check`: correcto; 220 enlaces locales en diez documentos afectados,
      cero rotos y sin espacios finales, incluidos tres archivos nuevos.

Compatibilidad: HTTP/DTO/URLs/cuerpos/éxitos/errores actuales, incluido PUT animal
primitivo, módulos/SDK operativo/schemas/índices/TTL/recuperación conservados.
Código nuevo sin integración o consultas al arranque/CRUD. Dos dependencias
existentes ahora declaradas directas con versión exacta. No cambia medicina/IA,
clínica/códigos/acceptedAt/48 h/nameHistory (nombres), guarda inicial/V1 o decisiones
funcionales pendientes. coverage INCOMPLETE/remoteEffects NOT_ASSESSED y transferencia
deshabilitada. Sin Mongo/S3/AWS/Docker reales, migraciones/índices ejecutados,
despliegue, commit o push. No prueba SDK futuro, Mongo/failover, TLS/proxies,
retención, corte estable ni commit conjunto. Permiso previo conserva incertidumbre.

Siguiente paso concreto: auditar/cerrar contrato ticket/pin/sellado ante
confirmaciones concurrentes y cambios entre declaración y envío, incluidas rutas
legacy/selladas/fallos inciertos. Implementar/probar guardas con dobles antes de
conectar dispatcher a AnimalMediaUploads/callers. Luego preparar arnés Mongo +
transporte falso; ejecución real requiere autorización específica. Siguen pendientes
otros writers/legacy/BDA, cobertura/aislamiento/retención, autorizador de corte y
commit de negocio, sin recuperar MAY_RUN/legacy por edad/error.

### Subbloque 37: fence del ticket frente a permiso y sellado

2026-10-27, base `ffd7309`, rama `codex/animal-transfer-planning`; árbol limpio,
HEAD/referencia origin coincidentes y últimos cuatro commits comprobados al
retomar. Sin fetch, descarte o commits del agente. Contrato registrado antes del
código en [animal-media-promotion-ticket-fence.md](./animal-media-promotion-ticket-fence.md).

Trabajo terminado:

- [x] Auditado el pin/seal vigente: ambos CAS sobre el mismo ticket, pin/sello
      insert-only. La declaración previa solo leía en snapshot, e intención/
      autorización no tocaban ticket. Esa lectura no compite con seal posterior.
- [x] mediaPromotionRevision opcional en AnimalMediaUpload/schema, sin default,
      backfill, índice o TTL. Ausencia distinta de cero; contador inválido/agotado
      falla cerrado. No entra en definición/hash ni se expone en DTO o URLs.
- [x] DECLARE_EFFECT/INTEND_ATTEMPT/AUTHORIZE_ATTEMPT releen ticket ordinario
      fijado y no sellado, reconstruyen definición/hash completos y escriben CAS
      sobre ese documento en MISMA transacción que journal/control/puerta/filas.
      Cambio de pin/identidad/contenido/sello o coincidencia cero revierte todo;
      no se refija definición ni se adopta legacy/generaciones.
- [x] Seal ganador invalida autorización con snapshot antiguo; autorización
      ganadora conserva permiso incluso si seal confirma antes del envío. No se
      prohíbe seal, reserva propiedad exclusiva o inventa rollback remoto.
      Revocación/evidencia tardía siguen permitidas sin exigir ticket no sellado.
- [x] 39 pruebas nuevas del adaptador con store optimista simulado y métodos
      reales de pin/seal. Tres pasos, rollback, mutaciones, contador, ambos órdenes
      de carrera y uso del pin ganador. Cuatro pruebas adicionales del dispatcher
      con SDK/Node handler reales y transporte nativo falso/guarda cero sockets:
      sello antes de intención, antes de permiso, después de commit/reply pausado
      y antes de SDK retry. UNKNOWN/permisos previos conservados.
- [x] Arnés Mongo ampliado con pausas UPLOAD_FENCE/UPLOAD_SEAL y dos carreras;
      snapshot de rollback incluye ticket y monitor exige su update en transacción.
      **28 casos preparados/compilados, ninguno ejecutado en este bloque.** Dos
      clientes, allowlists y namespace propio por caso conservados. Los 26 casos
      aprobados del 33 corresponden al código anterior a este cambio.
- [x] Impacto funcional central actualizado en guía frontend: contrato anterior/
      nuevo, ajustes, integración/errores, compatibilidad y riesgos. Mapa,
      estrategia, aislamiento, modelo, persistencia, dispatcher, arnés y auditoría
      distinguen soporte implementado del objetivo aprobado y pendientes.

Validación exacta:

- Focalizada de fence/persistencia/dispatcher: **3 suites/144 pruebas aprobadas**,
      **5.75 s**, antes de añadir las cuatro pruebas finales del dispatcher.
- `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **96 suites/1533 pruebas aprobadas**, **42.68 s**, frente a 95/1490: 43
      casos nuevos incluidos. Jest fuera del sandbox por EPERM de caché conocido;
      sin conexiones reales. Ocho suites globales heredadas siguen como deuda
      separada; no afirmar suite global verde. Aviso heredado Node20/AWS no bloqueante.
- `npm run build`: correcto.
- `npm run test:integration:media-promotion:check`: correcto; compila todos los
      arneses, sin ejecutar casos o conectar Mongo.
- ESLint de ocho TypeScript nuevos/modificados correcto. Prettier aplicado solo
      a esos archivos. Sin instalación/actualización de paquetes.
- `git diff --check`: correcto; 244 enlaces locales comprobados en once
      documentos afectados, cero rotos y sin espacios finales. Incluye el
      documento nuevo; el TypeScript nuevo también se comprobó por separado.

Compatibilidad: HTTP/DTO/URLs/cuerpos/éxitos/errores actuales, incluido PUT animal
primitivo, conservados. Campo técnico opcional de schema sin migración/índices.
Sin nuevas consultas/condiciones en pin/seal operativo, módulos/callers actuales
o cambios de SDK/dependencias. No se modifica medicina/IA, nameHistory (nombres),
guarda inicial/V1 o recuperación previa al permiso; sin períodos CLOSED fabricados.
Objetivo histórico exacto/copia independiente y decisiones de negocio pendientes
intactos. coverage INCOMPLETE/remoteEffects NOT_ASSESSED y transferencia completa
deshabilitada. Sin operaciones Mongo/S3/AWS/Docker reales, despliegue, commit o push.

Límites: pruebas con dobles no acreditan esta carrera en Mongo/failover. El fence
protege metadata local/permisos nuevos; no cierra copias remotas previas ni evita
delete/recreate o múltiples efectos de journals distintos sobre un ticket. No
serializa todo el callback, no acredita ACK/MATCH ni autoriza corte estable.

Siguiente paso concreto: completar arnés opt-in Mongo + dispatcher con transporte
falso, para permiso/sellado/retries/fallos de evidencia sin AWS. Su ejecución
requiere autorización específica del entorno y nuevo registro de versiones,
topología/puerto/resultados/limpieza; no reutilizar la autorización del 33. Cerrar
verificación del resultado/sellado y mapeo HTTP antes de conectar callers. Otros
escritores/legacy/BDA, retención/aislamiento/cobertura remota, autorizador de corte,
commit de negocio, OTP, solicitudes, notificaciones e histórico final pendientes.

### Subbloque 38: arnés opt-in Mongo + dispatcher/transporte falso

2026-10-27, base `13a2146`, rama `codex/animal-transfer-planning`, árbol limpio y
HEAD/referencia origin coincidentes al retomar; últimos cinco commits comprobados.
Sin fetch/descarte. Contrato registrado antes del código en
[animal-media-promotion-dispatch-mongo-integration.md](./animal-media-promotion-dispatch-mongo-integration.md).

Trabajo terminado:

- [x] Nuevo comando `npm run test:integration:media-promotion-dispatch` y su
      `:check`, config/globalSetup propios; opt-in exclusivamente por
      MEDIA_PROMOTION_DISPATCH_MONGO_TESTS=1 y MEDIA_PROMOTION_DISPATCH_MONGO_TEST_URI.
      Parser loopback estricto existente, sin fallback a variables de aplicación/
      arneses anteriores. El check solo compila TODOS los arneses.
- [x] Fixture hereda siembra desde create NOT_STARTED con marca inicial,
      adquisición/permiso, dos clientes, monitor, índices, barreras y limpieza
      existentes. Namespace aleatorio propio animalrecord_dispatch_test_<UUID>,
      allowlist independiente de cinco colecciones, sin ampliar anteriores.
      No .env/AppModule, infraestructura automática o credenciales reales.
- [x] SDK/dispatcher/NodeHttpHandler reales con credenciales sintéticas fijas;
      https.request falso por guion y streams, http.request rechazado. Socket.connect
      solo reenvía al método original con receptor intacto para loopback/puerto
      Mongo seleccionado; admite forma normalizada Node y rechaza sockets Unix,
      hosts/puertos distintos. No reemplaza send/handle o transacciones Mongo.
      Solo conserva método/path/source, sin firmas o Authorization.
- [x] **21 escenarios combinados preparados y compilados, NO ejecutados contra
      Mongo**: foto/diario y permiso durable previo a petición nativa falsa;
      transacción journal/control/ticket/filas; SDK retry/redirect/agotamiento;
      sello ganador frente a snapshot antiguo; sello/revocación/cierre entre
      intención/permiso; permiso reconocido/reply pausado que aún envía después;
      pérdida de ack de intención/permiso/respuesta tras commit reconocido;
      rollback de respuesta por CAS cero, retry bloqueado, dos dispatchers/clientes
      y CAS tardío de evidencia. Recuento AST de tablas literales, sin cargar suite.
- [x] Drenaje libera pausas, espera sends observados y destruye dispatchers antes
      de limpieza. Guardas de transporte conservadas hasta cerrar Mongo y restauradas
      en finally. Snapshot/limpieza/allowlists del arnés anterior sin cambios;
      mantiene sus 28 casos preparados. No se adoptan journals/intentados anteriores.
- [x] 57 pruebas nuevas sin conexión de opt-in/URI/propiedad/allowlists/configs,
      rechazo antes de conectar, sockets/HTTP/HTTPS/restauración y SDK real con store
      simulado en éxito/retry/pausa. Namespace impreso por setup fallido es generado,
      no una base creada: createConnection lanza una excepción inyectada.
- [x] Guía frontend central y mapa/estrategia/modelo/persistencia/dispatcher/fence/
      arnés anterior/auditoría actualizados, separando soporte de pruebas del objetivo
      aprobado y pendientes. Entorno futuro concreto propuesto, sin inspección Docker.

Validación exacta:

- Primera compilación señaló tipos de lectura lean de Mongoose; corregidos en
      soporte de prueba. Primera focalizada: 53/56, tres fallos del doble por host
      frente a hostname y pausa/timeout; corregidos destino y manejo de rechazos/
      drenaje. Siguiente focalizada **1 suite/56 pruebas aprobadas, 9.145 s**.
      Después se añadió el caso 57 de receptor/restauración de Socket.connect.
- Primera regresión: **94 suites aprobadas/3 fallidas, 1557 pruebas aprobadas/33
      fallidas, 51.376 s**. Descriptor del delegado sintético quedaba en registro
      de Jest y se reinstalaba al restaurar mocks en suites HTTP. Corregido orden
      de limpieza y añadida aserción de restauración posterior. Focalizada posterior:
      **4 suites/94 pruebas aprobadas, 7.756 s**.
- Regresión FINAL `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **97 suites/1590 pruebas aprobadas, 43.465 s**, frente a 96/1533; incluye
      las 57 nuevas. Ocho suites globales heredadas siguen como deuda separada;
      no afirmar suite global verde. Aviso Node20/AWS SDK heredado no bloqueante.
- `npm run build`: correcto. `npm run test:integration:media-promotion-dispatch:check`:
      correcto, repetido tras ajustes finales de fixture. Ningún caso Mongo ejecutado.
- ESLint de seis TypeScript nuevos correcto; primera pasada señaló referencias
      de método/matchers any, corregidas. Prettier solo en esos archivos.
- Cinco comandos `--listTests`: una suite distinta cada uno. Nuevo comando con
      opt-in forzado a 0 rechaza en globalSetup antes de conectar: npm exit 1 esperado,
      cero casos; wrapper de verificación exit 0 y variable restaurada en finally.
      Jest fuera del sandbox por EPERM de caché conocido, sin infraestructura real.
- `git diff --check`: correcto; 257 enlaces locales en once documentos afectados,
      cero rotos/sin espacios finales. Ocho archivos nuevos también comprobados
      por separado, sin espacios finales o marcadores de conflicto.

Compatibilidad: solo soporte de pruebas/config/scripts; sin cambios en src,
dependencias, módulos/schemas/índices productivos, consultas o latencia HTTP,
DTO/URLs/cuerpos/éxitos/errores vigentes (incluido PUT animal primitivo). Medicina/IA,
nameHistory (nombres), guarda inicial/V1, recuperación previa y decisiones pendientes
intactos. Objetivo histórico exacto/copia independiente sin cambios. Transferencia
deshabilitada; INCOMPLETE/NOT_ASSESSED. Sin Mongo/S3/AWS/Docker reales, descargas,
migraciones/índices ejecutados, despliegue, commit o push.

Límites: 57 guardas con dobles no son los 21 casos Mongo nuevos ni los 28 anteriores.
La aplicación que pierde respuesta después de commit reconocido no reproduce red
rota o UnknownTransactionCommitResult. HTTP falso no acredita copia, ACK/MATCH,
sellado verificado, fin remoto, retención/corte estable o commit de negocio.

Siguiente paso concreto: revisar/autorizar el entorno propuesto en el documento
del bloque: Docker Linux LOCAL, imagen Mongo 8.0.34 por digest en caché, contenedor
nuevo animalrecord-dispatch-mongo-test-13a2146, tmpfs/--rm y 127.0.0.1:27018,
replica set animalrecord_dispatch_test de un miembro. Autorización específica para
inspección local, crear/inicializar, ejecutar 28+21 casos en comandos separados,
verificar cada namespace exacto y retirar SU contenedor. No reutilizar permiso del
33, conectar Atlas/27017 existente o descargar si falta imagen. Revalidar Git,
disponibilidad/topología/versiones/puerto, resultados por intento y limpieza antes
de afirmar validación real. Después cerrar verificación/sellado y mapeo HTTP antes
de callers. Otros escritores/legacy/BDA, retención/cobertura/corte estable, commit
conjunto, OTP, solicitudes, notificaciones e histórico final siguen pendientes.

### Subbloque 39: validación local autorizada de 28+21 casos

Inicio 2026-10-27 y cierre 2026-10-28 (America/Bogota), base `5245ce7`, rama
codex/animal-transfer-planning. Árbol inicialmente limpio, HEAD/referencia origin
coincidentes y últimos cinco commits comprobados, sin fetch/descarte. El usuario
autorizó específicamente el entorno/operaciones propuestos en el 38; no se dedujo
infraestructura real de «continúa». Registro iniciado antes de crear el contenedor:
[animal-media-promotion-dispatch-mongo-validation.md](./animal-media-promotion-dispatch-mongo-validation.md).

Trabajo terminado:

- [x] Inspección de contexto Docker efectivo/local y ausencia de overrides,
      nombre/puerto disponibles e imagen exacta en caché, sin descarga. Docker
      Desktop 4.44.3, cliente/Engine 28.3.2; consultas Docker/CIM iniciales denegadas
      por sandbox, repetidas con escalación. No se inició Docker Desktop ni se
      contactó Atlas o el Mongo existente de 127.0.0.1:27017 (PID 6252).
- [x] Creado solo animalrecord-dispatch-mongo-test-13a2146, ID completo
      93252bbc53d1961dcb91a20f5267eb1c5ed982dd0303c4b2f827bf44e774f16b,
      por digest mongo@sha256:4a4ab5d4834207389e0d7270fac988e21ffedccecba77991a552f755df229907,
      --pull never, tmpfs /data/db=1 GiB y /data/configdb=32 MiB, sin binds/volúmenes,
      AutoRemove, 1 GiB RAM y 1 CPU. Labels owner/base/revision comprobados y
      publicación exclusiva 127.0.0.1:27018→27017. Nombre/base corresponden a
      propuesta 13a2146, revision=5245ce7 identifica código efectivamente probado.
- [x] Inicializado únicamente SU replica set animalrecord_dispatch_test, un
      miembro primary anunciado 127.0.0.1:27017 dentro del contenedor. Mongo
      8.0.34, FCV 8.0, sesiones y topología verificados por comandos internos.
      URI de pruebas sin credenciales/base, directConnection=true. Variables
      propias de cada arnés activadas solo para su comando y restauradas en finally.
- [x] **28/28 persistencia y 21/21 dispatcher aprobados en la primera pasada**,
      sin cambios de código/tests, reejecuciones de suite o guardas relajadas.
      Dos clientes independientes por caso. Ambas carreras permiso/sello del 37,
      snapshot obsoleto, transacción journal/control/ticket/filas, retries/redirect,
      ack perdido después de commit reconocido, evidencia tardía y dos dispatchers
      comprobados. SDK/Node handler reales con HTTP falso; sin S3/AWS real.
- [x] 49 namespaces aleatorios exactos capturados. AfterEach de cada caso sin
      error; consulta independiente comparó los 28 nombres antes del segundo
      arnés y los 49 al final: todos ausentes, solo admin/config/local. Listas
      exactas por caso conservadas en el registro; ningún drop por prefijo/manual.
- [x] Identidad/imagen/labels/aislamiento del contenedor propio revalidados antes
      de detenerlo por ID completo. Retirado por AutoRemove, ID ausente y 27018
      libre comprobados el 2026-10-28T00:03:32.3566049-05:00. Listener 27017 permanece
      en PID 6252. Docker Desktop, imagen y demás servicios preexistentes conservados.
- [x] Guía frontend central, mapa/estrategia/modelo/persistencia/dispatcher/fence/
      arneses/procedimiento/auditoría actualizados, separando validación ejecutada,
      objetivo aprobado y funcionalidad pendiente. Solo documentación versionada
      modificada; logs/reportes JSON locales ignorados en node_modules/.cache.

Validación exacta:

- `npm run test:integration:media-promotion -- --json --outputFile=...`:
      **1 suite/28 pruebas aprobadas, 15.29 s, npm exit 0**. Inicio UTC
      2026-10-28T04:53:29.465Z. Incluye índices reales/sin TTL y los dos casos
      permiso/sellado añadidos en el 37; no son solo los 26 históricos del 33.
- `npm run test:integration:media-promotion-dispatch -- --json --outputFile=...`:
      **1 suite/21 pruebas aprobadas, 14.38 s, npm exit 0**. Inicio UTC
      2026-10-28T05:00:29.004Z. Transporte S3 falso con sockets solo al Mongo local.
- Consulta final de los 49 nombres exactos: **remaining=[]**, únicamente
      admin/config/local, 2026-10-28T05:01:53.727Z. Limpieza verificada antes de
      retirar contenedor; ausencia posterior del contenedor/puerto comprobada.
- `npm run test:integration:media-promotion-dispatch:check`: correcto antes de
      conexión; compila todos los arneses. Node/npm 20.18.0/11.0.0, Mongoose/driver
      8.21.0/6.20.0, Jest/ts-jest/TypeScript 29.7.0/29.4.6/5.9.3; versiones SDK y
      detalles de aislamiento registrados. Una consulta de versión intentó ruta
      anidada de driver ausente; resuelta desde Mongoose sin instalación/cambio.
- Build, ESLint y regresión de negocio no repetidos porque solo cambia
      documentación. Las **97 suites/1590 pruebas del 38** mantienen su fecha y
      alcance; ocho suites globales heredadas siguen como deuda separada. No se
      afirma suite global verde ni se suman esos casos con los 49 para inventarla.
- `git diff --check`: correcto; 276 enlaces locales en trece documentos afectados,
      cero rotos/sin espacios finales, incluido el registro nuevo. Los 49 nombres
      documentados contrastados automáticamente con ambos logs, sin diferencias.

Compatibilidad: sin cambios en src/test/package.json, dependencias, módulos,
schemas/índices de aplicación, HTTP/DTO/URLs/cuerpos/éxitos/errores (incluido PUT
animal primitivo). Índices/filas creados y borrados únicamente en namespaces del
ensayo autorizado; no migraciones de aplicación. Medicina/IA, nameHistory
(nombres), guarda inicial/V1, recuperación previa y decisiones pendientes intactos.
Objetivo histórico exacto/copia independiente sin cambios. Transferencia completa
deshabilitada e INCOMPLETE/NOT_ASSESSED. Sin S3/AWS real, Atlas, despliegue, commit
o push. La autorización utilizada no habilita otro entorno/ensayo o limpieza general.

Límites: un nodo y dos clientes del mismo proceso no prueban failover/multinodo,
red real S3, autenticidad/retención de bytes, delete/recreate, fin remoto o corte.
Pins/ETags/hash/sellos/recibos sintéticos; HTTP 200 del doble no produce ACK/MATCH
automático ni permite sellar/transferir. Un permiso anterior conserva incertidumbre
tras revocación/sellado, sin recuperarlo por edad/lease/error/HEAD/token ausente.
Pérdida de respuesta después de commit reconocido no reproduce fallo de red o
UnknownTransactionCommitResult. Consumo de evidencia y negocio aún deben compartir
transacción en el futuro caller; el ensayo no implementa ese commit.

Siguiente paso concreto: contrato/colaborador aislado de verificación del resultado
y sellado ligado a definición/ticket/observación, pruebas de bytes/revisión,
cambios concurrentes y fallos de evidencia; documentar mapeo de errores antes de
conectar callers. No confundir un final observado con cierre de todos los intentos.
Otros escritores/legacy/BDA, aislamiento/retención/cobertura global, autorizador
de corte y commit conjunto, OTP específico, solicitudes, notificaciones e histórico
final siguen pendientes. Nueva ejecución real requiere autorización específica.

### Subbloque 40: verificación y sellado por efecto, sin integración operativa

2026-10-28, base `bcac363`, rama codex/animal-transfer-planning. Git inicialmente
limpio, HEAD/referencia origin coincidentes y cinco commits comprobados, sin
fetch/descarte. Contrato registrado antes del código en
[animal-media-promotion-verification.md](./animal-media-promotion-verification.md).

Trabajo terminado:

- [x] MediaPromotionVerifier aislado, sin provider Nest/caller HTTP. Recibe
      selección/scope/efecto y observationId UUID del backend, capturados antes
      de await. Sujeto de puerta/efecto/hash/contador obtenido por lectura snapshot;
      no concede fence/permisos. Query/revisión congeladas ante reader pausado.
- [x] HEAD/GET condicionado por ETag y VersionId observado/HEAD actual: bucket/
      key, MIME, uploadId, digest, revisión y tamaño deben coincidir. Cuenta bytes
      y SHA-256 por stream sin buffering completo; rechaza exceso/truncamiento,
      chunk no binario, cambios después de GET o errores y cierra cuerpo en finally.
      No lee temporal, copia, borra o adopta resultado de dispatcher/HTTP 200.
- [x] Puerto readonly de destino y AwsMediaPromotionDestinationReader, únicamente
      HeadObject/GetObject y cliente aportado por backend, sin .env/credenciales/
      bootstrap propios. GET fija revisión; HEAD 404 es ausencia, demás errores
      no inventan vacío. Solo stream Node y errores externos sanitizados.
      Cliente SDK falso en tests; no prueba transporte físico de estas lecturas.
- [x] MediaPromotionSealingPersistence separado del puerto de dispatch y realizado
      por el adaptador existente. readForSeal solo observa. sealVerified relee
      filas/ticket, compara gateRevision/contador capturados y definición/hash,
      cerca journal/control actuales y persiste MATCH+sealed+contador de ticket+
      revisión de puerta en la MISMA transacción. No S3 en tx ni referencias,
      owner/periodos/eventos de negocio. Sin schema/índice/TTL/default nuevo.
- [x] Contador ausente distinto de cero, corrupción/agotamiento rechazada. Ticket
      ya sellado/cambiado, token retirado, journal cerrado/marca ausente, owner/
      versión/lock o CAS cero no permiten sello parcial. No rebase/retry automático.
      El helper transaccional conserva su rechazo a callback sin resultado; nuevo
      callback devuelve valor interno explícito antes de retornar void al caller.
- [x] MATCH/sello admitidos con puerta previamente REVOKED si journal/claim aún
      actuales: revocar bloquea permisos nuevos, no evidencia técnica. Si puerta
      avanza durante I/O, sujeto queda obsoleto. Un final existente puede verificarse
      sin atribuir causalidad a un intento. Permisos previos/tokens conservados.
- [x] Error interno fijo READ/VERIFY/SEAL y CONFLICT/UNAVAILABLE/UNCERTAIN, sin
      causa/credenciales/payload/status SDK retryable. El caller conserva observationId
      ante error y puede consultar la fila por ID. Commit incierto puede haber
      confirmado MATCH+sello; encontrarlo no autoriza reenvío/traspaso. Observación
      tardía existente por apply sigue disponible aun cuando ya no pueda sellarse.
- [x] Guía frontend central actualizada: contrato anterior/nuevo, ajustes,
      integración/errores, compatibilidad y riesgos. Mapeo HTTP propuesto documentado
      sin publicarlo. Mapa/estrategia/modelo/persistencia/fence/dispatcher/aislamiento/
      arneses/auditoría enlazan límites y siguiente bloque.

Validación exacta:

- Dos suites nuevas: 69 casos de verificador/sellado sobre store optimista simulado
      y 16 del lector con cliente SDK falso. Primera focalizada **69 aprobadas/7
      fallidas de 76**, 7.392 s: callback transaccional nuevo sin retorno explícito,
      helper rechazaba tras commit simulado. Corregido sin relajar guarda. Segunda
      **76/76, 8.259 s**. Ampliación con nueve casos contador/snapshot/inserción:
      **2 suites/85 pruebas aprobadas, 6.572 s**.
- Regresión `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **99 suites/1675 pruebas aprobadas, 34.254 s**, frente a 97/1590; incluye
      las 85 nuevas. No incluye/repite los 49 escenarios Mongo reales del 39.
      Ocho suites globales heredadas siguen como deuda separada; no afirmar suite
      global verde. Aviso Node20/AWS SDK heredado no bloqueante.
- npm run build y npm run test:integration:media-promotion-dispatch:check correctos;
      este último compila todos los arneses, sin conectar ni ejecutar integración.
- ESLint de seis TypeScript nuevos/modificados correcto. Primera pasada señaló
      any de mocks, formato y generator async; corregidos con mocks tipados,
      formato y stream async. Prettier solo en esos seis archivos.
      Jest fuera del sandbox por EPERM de caché conocido, con dobles sin red real.
- git diff --check correcto; 293 enlaces locales en trece documentos afectados,
      cero rotos/sin espacios finales. Seis archivos nuevos comprobados también
      por separado, sin espacios finales o marcadores de conflicto.

Compatibilidad: sin nuevos HTTP/DTO/URLs/cuerpos/éxitos/errores públicos, incluido
PUT animal primitivo; sin cambios de dependencias, módulos, schemas/índices/TTL,
pin/promote/verifyFinal/seal o SDK operativos. No hay provider nuevo de sellado,
latencia/queries HTTP adicionales o integración con AnimalMediaUploads/dispatcher.
Medicina/IA, nameHistory (nombres), guarda inicial/V1, recuperación previa y
decisiones pendientes conservados. Objetivo exacto/independiente intacto; sin
transferencia completa, INCOMPLETE/NOT_ASSESSED. Sin Mongo/S3/AWS/Docker reales,
migraciones/índices ejecutados, descargas, despliegue, commit o push en este bloque.

Límites: modelos/cliente SDK simulados no acreditan Mongo real del nuevo método,
SDK/lecturas físicas, autenticidad/retención S3 o fin remoto. Puerto de evidencia
es de confianza, no firma/capacidad pública: JSON MATCH no prueba lectura de bytes.
Último HEAD y seal no impiden cambios posteriores o delete/recreate. Permisos
previos conservan incertidumbre; no se convierten en ACK/cierre/rollback. Los
49 resultados del 39 son anteriores a esta ampliación y no la validan. Ninguna
evidencia previa se consume para autorizar negocio; consumo y escrituras finales
deberán compartir transacción en el caller operativo aún inexistente.

Siguiente paso concreto: preparar extensión opt-in para sealVerified en Mongo y
lector SDK con transporte falso/guardas propias sin ampliar allowlists anteriores.
Incluir rollback de MATCH/sello/fences, snapshot viejo, permisos/sello en ambos
órdenes, revocación/cierre y respuesta perdida. Ejecución real con autorización
específica nueva. Después ciclo completo/wiring/configuración y mapeo HTTP antes
de integrar callers; no sustituir parcialmente confirmaciones vigentes. Otros
escritores/legacy/BDA, retención/cobertura/corte y commit de negocio, OTP específico,
solicitudes, notificaciones e histórico final siguen pendientes.

### Subbloque 41: arnés opt-in de verificación/sellado preparado

2026-10-28, base `17fe684`, rama codex/animal-transfer-planning. Git inicialmente
limpio y cinco commits comprobados; referencia origin LOCAL ahead 1 al retomar,
sin fetch/push ni asumir que la referencia remota estaba actualizada. Contrato
registrado antes del código en
[animal-media-promotion-seal-mongo-integration.md](./animal-media-promotion-seal-mongo-integration.md).

Trabajo terminado:

- [x] Nuevo comando npm run test:integration:media-promotion-seal y su :check,
      config/globalSetup propios, sin solapamiento con cinco comandos anteriores
      ni descubrimiento por npm test. Check compila TODOS los arneses, no ejecuta.
      Requiere MEDIA_PROMOTION_SEAL_MONGO_TESTS=1 y MEDIA_PROMOTION_SEAL_MONGO_TEST_URI,
      sin fallback a .env/AppModule/URI o opt-in de aplicación/otros arneses.
- [x] Parser loopback estricto existente, namespace aleatorio nuevo
      animalrecord_seal_test_<UUID>, marker/UUID y allowlist propia cerrada de cinco
      colecciones. No amplía allowlists anteriores. Fixture hereda apertura,
      monitor, índices, drenaje y limpieza; dos clientes, sin iniciar servicios.
- [x] Siembra desde create NOT_STARTED con MEDIA_PROMOTION_ROWS_V1 inicial,
      INTENT/adquisición/permiso normales. SHA de 32 bytes sintéticos se fija en
      el primer pin, sin reescribirlo, retag de MAY_RUN o generaciones/períodos
      ficticios. Grants de fixture no acreditan que CopyObject haya sido enviado.
- [x] S3Client/NodeHttpHandler/lector/verificador reales con credenciales/región
      sintéticas y transporte nativo readonly propio. HTTPS solo tras bind único
      de bucket/key ordinario, HEAD/GET y query acotada, GET If-Match. HTTP plano,
      PUT/POST/DELETE, hosts/keys/puertos ajenos denegados. Socket.connect permite
      únicamente Mongo loopback/puerto seleccionado. Reutiliza validador puro de
      sockets, sin cambiar/instanciar transporte PUT anterior. No mock de send o tx.
      Solo registra método/path/IfMatch/VersionId, sin firma/Authorization/cuerpo.
- [x] **23 escenarios preparados/compilados, NO ejecutados contra Mongo**:
      foto/diario y MATCH+sello/fences en la misma tx, SDK retry HEAD/GET readonly,
      412/404, bytes/revisión distintos, contador cambiado durante I/O, rollback por
      CAS/colisión de evidencia, permiso/sello y sello ordinario/verificado en ambos
      órdenes, revocación/cierre/token con GET pausado, ack perdido después de
      commit reconocido, retry posterior bloqueado, puerta ya revocada y final sin
      intentos. Pausas de tx antes de primera escritura para evitar locks retenidos.
- [x] Drenaje libera respuestas/queries pausadas y espera sends observados;
      destruye clientes SDK antes de limpieza/cierre Mongo y restaura guardas al
      final, también ante setup parcial. Faults deliberados de contador/token
      solo en namespace de prueba; no recuperación de aplicación o reglas nuevas.
- [x] 50 pruebas nuevas sin conexión de opt-in/URI/namespace/limpieza/allowlists,
      setup/configs/transporte y SDK+verificador reales sobre store simulado:
      éxito/retries HEAD/GET/pausa/bytes incorrectos. Nombres impresos por fallo de
      setup son generados: createConnection lanza excepción inyectada, sin base real.
- [x] Guía frontend central y mapa/estrategia/modelo/persistencia/fence/verificador/
      arneses/auditoría actualizados. Entorno concreto propuesto para validar 23
      nuevos + 49 de regresión, todavía sin autorización/inspección o ejecución real.

Validación exacta:

- Focalizada nueva: **1 suite/50 pruebas aprobadas, 18.582 s**, primera ejecución.
      No usa Mongo ni endpoints S3 reales; SDK/Node handler serializan/deserializan
      HEAD/GET contra respuestas nativas falsas y store optimista simulado.
- Regresión `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
      **100 suites/1725 pruebas aprobadas, 41.502 s**, frente a 99/1675. Incluye
      los 50 nuevos, NO los 23 escenarios Mongo preparados. Ocho suites globales
      heredadas siguen como deuda separada; no afirmar suite global verde. Aviso
      Node20/AWS SDK heredado no bloqueante.
- npm run build y npm run test:integration:media-promotion-seal:check correctos.
      Primera compilación detectó seed incompatible con método heredado y unión
      de promesas en la carrera; corregidos como seedSeal/observe<unknown> en
      soporte nuevo. Sin modificar arneses anteriores ni producción.
- ESLint de seis TypeScript nuevos correcto; Prettier solo en esos archivos.
      Sin instalación/actualización de paquetes. Jest fuera del sandbox por EPERM
      de caché conocido; no operaciones Mongo/S3/AWS/Docker reales.
- Nuevo --listTests descubre solo media-promotion-seal.mongo.integration.ts.
      Matriz de seis configuraciones/disjunción comprobada en tests sin conexión;
      comandos anteriores intactos. Nuevo opt-in forzado a 0 rechaza en globalSetup
      antes de conectar, npm exit 1 esperado y wrapper de verificación exit 0;
      variable restaurada en finally. Recuento AST de tablas literales: 23, sin
      importar/ejecutar la suite.
- git diff --check correcto; 299 enlaces locales en doce documentos afectados,
      cero rotos/sin espacios finales. Ocho archivos nuevos comprobados por separado,
      sin espacios finales o marcadores de conflicto.

Compatibilidad: solo tests/scripts/documentación. Sin cambios en src/dependencias,
módulos/schemas/índices/TTL de aplicación, queries/latencia HTTP, DTO/URLs/cuerpos/
éxitos/errores, incluido PUT animal primitivo. No callers, activación de referencias
o wiring nuevo. Objetivo exacto/independiente, nameHistory (nombres), guarda inicial/
V1, recuperación previa y reglas pendientes conservados. Transferencia deshabilitada,
INCOMPLETE/NOT_ASSESSED. Sin infraestructura real, migración, despliegue, commit o push.

Límites: las 50 guardas/SDK con transporte falso no son ejecución de los 23 casos
Mongo ni prueba de autenticidad/retención/fin remoto. MATCH, sello o HEAD no cierran
permisos previos. Fallo de aplicación DESPUÉS del commit reconocido no reproduce
red rota o UnknownTransactionCommitResult. Los 49 resultados reales del 39 son
anteriores al método de sellado del 40 y no validan este nuevo arnés.

Siguiente paso concreto: revisar/autorizar el entorno propuesto en el documento,
Docker Desktop Linux LOCAL, imagen Mongo 8.0.34 por digest de caché, contenedor
nuevo animalrecord-seal-mongo-test-17fe684, replica set animalrecord_seal_test de
un miembro en 127.0.0.1:27018, tmpfs/--rm/sin binds. Alcance de inspección local,
crear/inicializar, consultar versiones/topología, ejecutar 23+28+21 casos en tres
comandos y verificar/borrar SUS nombres exactos antes de retirar SU contenedor.
No reutilizar permiso del 39, contactar Atlas/27017 existente o descargar imagen.
Si cambia aislamiento/disponibilidad, detener y presentar diferencia. Registrar
resultados por intento/versiones/puerto/topología/limpieza. Después ciclo completo/
wiring/configuración/mapeo HTTP antes de callers; otros writers/legacy/BDA,
retención/cobertura/corte, commit de negocio, OTP, solicitudes, notificaciones e
histórico final siguen pendientes.

### Subbloque 42: validación local autorizada de verificación y sellado

2026-10-28 America/Bogota (2026-10-29 UTC), base `9f56736`, rama esperada y
referencia origin local coincidentes, sin fetch. Se preservaron cambios previos
de política documental en AGENTS.md y este plan. Autorización específica del
ensayo 23+28+21 y adicional para iniciar Docker Desktop cerrado.

- Primera pasada: sellado **23/23, 11.617 s**; persistencia **28/28, 13.103 s**;
  dispatcher **21/21, 10.377 s**. Sin arreglos de código/tests ni repetición.
- Mongo 8.0.34/FCV 8.0, replica set local de un miembro, 127.0.0.1:27018,
  imagen de caché por digest y tmpfs. SDK real con transporte S3 falso.
  Versiones, tiempos y limpieza por namespace en el
  [registro técnico existente](./animal-media-promotion-seal-mongo-integration.md).
- 72 nombres exactos verificados ausentes por consulta independiente; solo
  admin/config/local. Contenedor propio eliminado, 27018 libre y 27017 conserva
  PID 6068. Compilación de todos los arneses correcta; build/lint/regresión del
  41 no repetidos al no cambiar código. Ocho suites globales heredadas pendientes.
- Cierre documental: git diff --check correcto; 65 enlaces locales comprobados,
  cero rotos. Los 72 nombres del registro coinciden exactamente con los tres logs.

Compatibilidad: sin cambios en src/test/package, dependencias o contratos HTTP;
PUT animal primitivo y guía frontend siguen vigentes. No Atlas/S3/AWS reales,
migración de aplicación, despliegue, commit o push. No prueba multinodo/failover,
fin remoto, retención o corte estable; permisos previos siguen inciertos,
INCOMPLETE/NOT_ASSESSED y transferencia deshabilitada. Siguiente: contrato/ciclo
completo/configuración/mapeo HTTP antes de callers; no reutilizar este permiso.

### Subbloque 43: ciclo interno de confirmación ordinaria, aislado

2026-10-28 America/Bogota, base `ff29a94`, rama esperada y referencia origin local
coincidentes, árbol inicialmente limpio; sin fetch. Implementado
[MediaPromotionConfirmation](../src/context/animal-media/application/media-promotion-confirmation.ts):
contexto/IDs backend capturados, puerta nueva, declaración desde ticket fijado,
HEAD previo, dispatcher controlado si falta final y verificación/MATCH+sello juntos.
Final existente y SDK 409/412 solo permiten verificación, nunca otra copia;
errores locales de permisos/evidencia y otros errores de envío detienen el ciclo.
Una instancia/un uso, sin adopción de permisos/efectos/MATCH, retry de aplicación,
rollback inferido o éxito fabricado tras commit incierto. IDs originales conservados.
Puerto de factoría/error movido a dominio con reexport compatible del dispatcher.

Validación: **101 suites/1762 pruebas aprobadas, 33.962 s**, comando seleccionado
habitual de animal/interface, animal-transfer, user/interface y medical-document.
Incluye **37 casos nuevos** con adaptador Mongo sobre store simulado y SDK real/
transporte nativo falso: foto/diario, retries físicos, permisos visibles antes
de enviar, final existente, conflictos, respuesta perdida en cada fase, retiro
de claim/revocación durante I/O, mutación de entradas y limpieza. Socket real
denegado; no arneses Mongo ejecutados. Ocho suites globales heredadas pendientes.
Build, compilación de todos los arneses y ESLint de cuatro TypeScript correctos.
Prettier check y git diff --check correctos; siete archivos revisados, 114 enlaces
locales comprobados, cero rotos o marcadores de conflicto/espacios finales.
La primera focalizada encontró uso ES2022 en test/EPERM de caché; luego errores
del helper XML y de expectativa de cleanup (SDK también destruye su handler).
Corregidos los tests, sin relajar protocolo; pasada focalizada intermedia 77/77.
La primera regresión fue 1759/1762 por cleanup; la final indicada pasó completa.

Compatibilidad: sin provider/import Nest, callers, DTO/HTTP/errores/latencia nuevos,
incluido PUT animal primitivo; guía frontend vigente, sin ajustes necesarios.
Sin schemas/índices/TTL/dependencias nuevos, infraestructura real, migración,
commit/push o despliegue. Límite técnico de efectos 5 GiB conservado incluso con
final existente; tickets sellados/legacy/fallback permanecen fuera del ciclo.
Objetivo exacto/independiente, guarda inicial/V1, recuperación previa y decisiones
de negocio intactos; transferencia deshabilitada e INCOMPLETE/NOT_ASSESSED.

Siguiente: factoría/configuración controladas y mapeo HTTP antes de conectar ambos
callers conjuntamente; revisar requisito operativo de índices sin instalarlos.
Prueba Mongo del ciclo nuevo requiere arnés y autorización específicos. Retención,
otros escritores, corte estable, commit de negocio, OTP/solicitudes/notificaciones
e histórico final continúan pendientes. Contrato durable en
[verificación](./animal-media-promotion-verification.md), dependencias en el mapa.

### Subbloque 44: factoría AWS aislada y errores HTTP del ciclo

2026-10-28 America/Bogota, base `913c52c`, rama/referencia origin local coincidentes,
árbol inicialmente limpio y cinco commits comprobados; sin fetch/descarte.

- [AwsMediaPromotionConfirmation](../src/context/animal-media/infrastructure/aws-media-promotion-confirmation.ts):
  bucket/una región comercial/credenciales backend explícitos y retries positivos,
  por defecto 3. Configuración capturada, sin custom endpoint/agent/handler/plugins
  o redirects. Cliente lector privado por confirmación y dispatcher controlado;
  ambos se liberan al terminar o fallar. Lector con endpoint regional fijo; un
  override ambiental de copia ajeno se rechaza antes de permiso/delegación.
  SDK anota credenciales: entregar copias mutables del snapshot o provider, sin
  mutar la configuración capturada. IDs siguen aportados/conservados por backend.
- [Mapper HTTP](../src/app/animal-media/media-promotion-http-error.ts) conectado al
  filtro: CONFLICT 409, UNCERTAIN 500, UNAVAILABLE en INSPECT/VERIFY 502 y demás
  etapas 500. Mensajes fijos, sin cause/metadata/IDs ni log del error crudo; misma
  envoltura statusCode/message/path/timestamp. Otras ramas del filtro intactas,
  con formato normalizado. Guía frontend actualizada antes de activar callers.
- Revisión de requisito de replica set/transacciones e índices declarados, sin
  instalarlos ni implementar readiness. Persistencia/factoría fuera del grafo
  Nest actual; no cambios en AnimalMediaUploads o callers foto/diario.

Validación: **3 suites/90 pruebas focalizadas, 6.673 s**; regresión seleccionada
`npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`:
**102 suites/1797 pruebas aprobadas, 38.332 s**. Añade 27 casos de configuración/
SDK/ciclo/limpieza y ocho de salida HTTP. Pruebas con adaptador/store simulado,
SDK real/transporte nativo falso y sockets denegados; no Mongo/S3/AWS/Docker reales.
La primera focalizada detectó el snapshot de credenciales congelado entregado
al SDK: corregido copiándolo antes del uso, incluida respuesta del provider.
Se ajustaron tipado/matcher de pruebas sin alterar guardas. Build, compilación
de TODOS los arneses y ESLint de cinco TypeScript correctos. Ocho suites globales
heredadas siguen pendientes; esta regresión no acredita suite global verde.
Prettier y git diff --check correctos; nueve archivos revisados y 156 enlaces
locales comprobados, cero rotos o marcadores de conflicto/espacios finales.

Compatibilidad: éxitos/PUT animal primitivo y flujos existentes conservados;
mapear el nuevo error no activa sus callers. Sin schemas/índices/TTL/dependencias,
migraciones, despliegues, commit o push. Sin nuevo MD; contexto/contrato/impacto
centralizados en plan, verificación, mapa y guía frontend. Objetivo exacto/
independiente, nameHistory, guarda inicial/V1 y recuperación previa intactos.
Transferencia deshabilitada; INCOMPLETE/NOT_ASSESSED y permisos inciertos conservados.

Siguiente: arnés opt-in Mongo del ciclo completo/factoría con transporte falso,
sin ampliar allowlists anteriores o reutilizar el permiso cerrado del 42. Ejecutar
solo con aprobación específica del entorno. Luego requisitos/índices operativos
y conexión conjunta de callers. Otros escritores, retención/corte, commit de
negocio, OTP/solicitudes/notificaciones e histórico final siguen pendientes.

### Subbloque 45: arnés opt-in del ciclo completo preparado

2026-10-28 America/Bogota, base `9de88d2`, rama/referencia origin local coincidentes,
árbol inicialmente limpio y cinco commits comprobados; sin fetch o descarte.

- Comando `npm run test:integration:media-promotion-confirm` y :check propios;
  config/globalSetup, opt-in MEDIA_PROMOTION_CONFIRM_MONGO_TESTS=1 y URI dedicada.
  Sin .env/AppModule o inicio automático. :check compila todos los arneses.
- Namespace animalrecord_confirm_test_<UUID> por caso, marker/allowlist cerrada
  propia de cinco colecciones, dos clientes y parser/monitor/cleanup existentes.
  No se amplían allowlists, configs o transportes anteriores. Primer pin sintético
  correcto y journal opt-in desde create NOT_STARTED, adquisición/permiso normales.
  El fixture NO abre puerta/declara efecto/siembra grants: lo hace la factoría real.
- Transporte nuevo ligado a fuente/destino/revisiones: PUT condicional y HEAD/GET,
  sin otros métodos/keys/hosts. SDK/Node handler/ciclo reales; un segundo cliente
  comprueba permiso nuevo visible antes de cada PUT falso. Sin firmas/credenciales/
  cuerpos registrados. Promesas subyacentes también drenadas ante timeout local;
  cierre SDK antes de cleanup y restauración de guardas después de cerrar Mongo.
- **22 escenarios compilados, NO ejecutados en Mongo**: foto/diario, final existente,
  retries PUT/HEAD/GET, 409/412, envío incierto, bytes inválidos, revocación/token
  durante preflight, revocación/cierre durante GET, pérdida de respuesta después
  de commit reconocido en cinco fases, rollback final y rechazo de replay/journal
  sin marca. No atribuir ACK/fin remoto o rollback a respuesta local/HEAD/MATCH.

Validación: focalizada inicial **1 suite/52 guardas aprobadas, 6.365 s**, sin Mongo;
regresión seleccionada habitual de animal/interface, animal-transfer, user/interface
y medical-document: **103 suites/1849 pruebas aprobadas, 34.482 s**. Incluye las
52 nuevas, no los 22 casos Mongo. Build, compilación de todos los arneses y ESLint/
Prettier de seis TypeScript correctos. Siete configs disjuntas verificadas; nuevo
--listTests descubre exactamente la suite nueva. Recuento AST de tablas: 22,
sin importar/ejecutar suite. Opt-in forzado a 0: rechazo explícito en globalSetup,
npm exit 1 esperado/wrapper exit 0 y variable restaurada; primera comprobación
bloqueada por EPERM de caché, repetida fuera del sandbox. Ocho suites globales
heredadas siguen como deuda separada; no se afirma suite global verde.
git diff --check correcto; diez archivos revisados y 82 enlaces locales comprobados,
cero rotos/conflictos/espacios finales. Scripts anteriores y dependencias idénticos
a HEAD; únicamente se añadieron los dos comandos nuevos.

Compatibilidad: solo tests/scripts/documentación, sin src/dependencias/schemas/
índices de aplicación, HTTP/éxitos/errores/latencia nuevos (incluido PUT primitivo).
No requiere cambios frontend ni nueva sección en su guía; mapa de módulos intacto.
Sin Mongo/S3/AWS/Docker reales, migración, despliegue, commit/push o nuevo MD.
Transferencia deshabilitada e INCOMPLETE/NOT_ASSESSED; guarda inicial/V1 y reglas
de negocio conservadas. Datos/revisiones S3 sintéticos, no fallo real de red Mongo
o UnknownTransactionCommitResult, ni prueba de retención/corte estable.

Siguiente: revisar y autorizar el entorno concreto del
[registro técnico existente](./animal-media-promotion-verification.md): Mongo 8.0.34
de caché por digest, contenedor nuevo animalrecord-confirm-mongo-test-9de88d2,
replica set de un miembro en 127.0.0.1:27018 y tmpfs; 94 casos (22+23+28+21),
cuatro comandos y limpieza exclusiva verificada. Nada de ese entorno se inspeccionó
o arrancó en este bloque; no reutilizar permiso del 42. Después requisitos/índices
operativos y conexión conjunta de callers. Otros escritores/retención/corte,
commit de negocio, OTP/solicitudes/notificaciones e histórico final pendientes.

### Subbloque 46: ensayo local autorizado del ciclo completo y regresión

2026-10-28 America/Bogota / 2026-10-29 UTC. Base `9de88d2`, rama/referencia origin
local coincidentes, sin fetch. Diez cambios del 45 sin commit preservados y probados;
huella de ocho archivos de pruebas/scripts registrada y revalidada al cerrar.

- **94/94 casos aprobados en primera pasada**, cuatro comandos: confirmación
  **22/22, 12.058 s**; sellado **23/23, 8.04 s**; persistencia **28/28, 8.261 s**;
  dispatcher **21/21, 10.411 s**. Sin arreglos de código/tests o repeticiones.
- Mongo 8.0.34/FCV 8.0, replica set de un miembro animalrecord_confirm_test,
  127.0.0.1:27018, imagen de caché por digest/tmpfs/--rm. Docker Desktop ya estaba
  iniciado; contexto/nombre/puerto/versiones/topología e aislamiento comprobados.
  Autorización expresa usada solo en ese entorno. SDK/Node handler reales y S3 falso.
- AfterEach/marker/allowlists completados; consultas independientes comprobaron
  los 22 nombres nuevos y al final los 94 exactos, ninguno presente. Contenedor
  propio eliminado por ID, 27018 libre y Mongo ajeno de 27017 conserva PID 6068.
  Versiones, tiempos, fuente probada e inventario de limpieza en el
  [registro existente](./animal-media-promotion-verification.md).
- Cierre: git diff --check correcto, 83 enlaces locales comprobados/cero rotos;
  inventario de 94 namespaces coincide exactamente con los cuatro logs.

Compatibilidad: solo documentación en el 46, sin src/tests/scripts modificados
respecto del 45. No se repiten build/lint/regresión sin cambios de código; las
103/1849 del 45 y estos 94 Mongo son resultados separados. Ocho suites globales
heredadas siguen pendientes. Sin Atlas/S3/AWS reales, descarga, migración de
aplicación, despliegue, commit o push; sin nuevo MD o ajustes frontend.
Un nodo/HTTP falso no acredita autenticidad S3, failover/red rota, cierre remoto,
retención o corte estable. Permisos inciertos, guarda inicial/V1 y recuperación
previa intactos; INCOMPLETE/NOT_ASSESSED y transferencia deshabilitada.

Siguiente: readiness/requisitos de índices (sin crearlos automáticamente) y
conexión conjunta de callers foto/diario. La autorización del ensayo queda cerrada;
no se reutiliza para ese trabajo. Otros escritores, retención/corte, commit de
negocio, OTP/solicitudes/notificaciones e histórico final continúan pendientes.

### Subbloque 47: requisitos Mongo versionados e inspector de solo lectura

2026-10-28 America/Bogota, base `74a6d00`, rama/referencia origin local coincidentes,
árbol inicialmente limpio y cinco commits revisados; sin fetch o descarte.

- Manifiesto MEDIA_PROMOTION_MONGO_REQUIREMENTS_V1 explícito/inmutable: cuatro
  colecciones/14 índices, contrastados con sus schemas. Evalúa claves/orden,
  unique/partial/sparse/collation/visibilidad y construcción; informa faltantes,
  TTL y unicidad adicional sin revisar. Sin crear, eliminar o remediar índices.
- Inspector sobre Db y nombre esperado suministrados por backend, solo comandos
  de metadata primary/maxTimeMS. Fallo sanitizado sin parcial o catálogo vacío.
  Reporte SATISFIED/BLOCKED de requisitos observados con transactions NOT_PROBED,
  data NOT_ASSESSED y activation DISABLED. Metadata antigua no adquiere fence ni
  autoriza commit/envío. Replica set primary/sesiones observado; mongos no validado.
  No se impone una nueva versión Mongo o regla de negocio para avanzar.
- Sin provider/endpoint/arranque, conexiones, sesiones/tx, datos leídos o escritura
  desde inspector. Ocho escenarios Mongo añadidos al arnés de confirmación: ahora
  30 preparados/compilados, NO ejecutados con esta versión. Sus cambios deliberados
  de índices/colección solo serán fixtures propios de un ensayo futuro autorizado.
  Monitor incluye metadata sin registrar respuestas; allowlists/parser intactos.

Validación: focalizada inicial **1 suite/43 pruebas aprobadas, 5.965 s**; añadido
caso de tipo de colección ausente y guardas de tipado. Regresión seleccionada
habitual de animal/interface, animal-transfer, user/interface y medical-document:
**104 suites/1893 pruebas aprobadas, 34.739 s**, incluye las 44 nuevas, no los
30 escenarios Mongo. Build, compilación de TODOS los arneses y ESLint de cinco
TypeScript correctos. Se corrigió type opcional de catálogo sin asumir collection,
tipado de documentos del driver y writeConcern de creación de índices en fixture
(opción del handle de colección). Ocho suites globales heredadas siguen como deuda;
no se afirma suite global verde. Prettier y git diff --check correctos; ocho archivos
revisados y 130 enlaces locales comprobados, cero rotos/conflictos/espacios finales.

Compatibilidad: ningún caller/HTTP/cuerpo exitoso/latencia cambia, incluido PUT
animal primitivo; guía frontend vigente sin ajustes por este bloque. Schemas,
índices declarados, autoCreate/autoIndex, dependencias y scripts intactos.
Sin Mongo/S3/AWS/Docker reales, migración, despliegue, commit/push o nuevo MD.
NameHistory, objetivo de histórico exacto/copia independiente, guarda inicial/V1
y recuperación previa conservados. Transferencia deshabilitada, INCOMPLETE/
NOT_ASSESSED; reporte no afirma capacidad de transacción, integridad de datos,
retención, cierre remoto, corte estable o despliegue preparado.

Siguiente: revisar/autorizar entorno desechable propuesto para **102 casos**,
Mongo 8.0.34 de caché por digest, contenedor animalrecord-readiness-mongo-test-74a6d00,
replica set animalrecord_readiness_test en 127.0.0.1:27018/tmpfs; índices/colección
alterados solo en SUS namespaces. Ejecución/versiones/resultados/limpieza pendientes.
Después proceso operativo de índices y conexión conjunta foto/diario. La
autorización del 46 está cerrada. Otros escritores, retención/corte, commit de
negocio, OTP/solicitudes/notificaciones e histórico final siguen pendientes.
Contrato y propuesta en [verificación](./animal-media-promotion-verification.md).

### Subbloque 48: validación local autorizada del inspector y regresión

2026-10-28 America/Bogota / 2026-10-29 UTC. HEAD `74a6d00`, rama/referencia origin
local coincidentes, sin fetch. Ocho cambios sin commit del 47 preservados/probados;
huella de sus cinco archivos de código/tests capturada y revalidada al cerrar.

- **102/102 aprobados en primera pasada**: ciclo/inspector **30/30, 17.573 s**;
  sellado **23/23, 9.764 s**; persistencia **28/28, 11.746 s**; dispatcher
  **21/21, 10.441 s**. Sin arreglos, repeticiones o relajación de guardas.
- Mongo 8.0.34/FCV 8.0, replica set de un miembro animalrecord_readiness_test,
  contexto Docker local, 127.0.0.1:27018, imagen de caché por digest/tmpfs/--rm.
  Desktop ya iniciado; identidad/puerto/versiones/topología/aislamiento comprobados.
  Cambios de índices/una colección hechos solo por fixtures propios autorizados;
  el inspector consultó metadata sin reparar/escribir ni adquirir fence.
- Consultas independientes confirmaron los 30 nombres nuevos y los 102 exactos
  al terminar: ninguno presente. Contenedor retirado por ID, 27018 libre y Mongo
  de 27017 conserva PID 6068, sin conectarse a él. Versiones, tiempos, árbol probado
  e inventario por namespace en [registro existente](./animal-media-promotion-verification.md).
- Cierre: git diff --check correcto; 88 enlaces locales comprobados/cero rotos,
  los 102 nombres documentados coinciden con los cuatro logs y la huella del
  código/tests probado sigue idéntica.

Compatibilidad: solo documentación cambia en el 48; código/tests del 47 intactos.
Build/lint/check y regresión 104/1893 anteriores mantienen su alcance, sin repetición
por rutina; estos 102 Mongo son evidencia separada. Ocho suites globales heredadas
siguen pendientes. Sin Atlas/S3/AWS reales, descarga, migración de aplicación,
despliegue, commit/push, nuevo MD o ajustes frontend. Callers/éxitos/PUT primitivo
intactos; transferencia deshabilitada e INCOMPLETE/NOT_ASSESSED.

Un nodo y S3 falso no prueban multinodo/failover, red rota, autenticidad, cierre
remoto/retención/corte estable. SATISFIED sigue siendo metadata observada, no permiso
o transacción probada. La autorización del 48 queda utilizada y cerrada. Siguiente:
proceso operativo versionado de índices/remediación sin ejecución automática y
conexión conjunta foto/diario. Otros escritores, retención/corte, commit de negocio,
OTP/solicitudes/notificaciones e histórico final continúan pendientes.

### Subbloque 49: proceso versionado de adiciones de índices y colecciones

2026-10-28 America/Bogota, base `43f8804`, rama/referencia origin local coincidentes,
árbol inicialmente limpio y cinco commits revisados, sin fetch/descarte.

- [Operador prepare/apply](../src/context/animal-media/application/media-promotion-index-maintenance.ts)
  con plan MEDIA_PROMOTION_INDEX_PLAN_V1: manifiesto/base/bloqueos/acciones ligados
  por digest estable, hora excluida. prepare no escribe; apply exige base/digest
  revisados, un uso por instancia y acciones restantes idénticas tras cada paso.
  Solo añade colecciones/índices faltantes declarados. Opciones incompatibles,
  TTL o unique extra bloquean el plan completo; sin drop/collMod/syncIndexes,
  transformación de datos, borrados de duplicados o cambio de reglas de negocio.
- [Adaptador DDL Mongo](../src/context/animal-media/infrastructure/mongo-media-promotion-index-maintenance.ts)
  con Db aportado/target esperado, mayoría, collation simple y claves/opciones
  reconstruidas desde manifiesto. Sin URI/.env/CLI/provider/arranque. No ejecución
  desde inspector/factoría/callers HTTP. Límite por comando/ack no prueba cancelación.
- DDL sin transacción/rollback, sin retry automático. Error al aplicar conserva
  UNCERTAIN, paso en duda y pasos reconocidos sanitizados. Revisión nueva explícita
  tras error; no convierte consulta posterior en éxito previo. Metadatos releídos
  no adquieren fence: coordinar ventana DBA sin cambios concurrentes. Digest no
  autentica al operador ni identifica un servidor distinto con el mismo nombre
  de base. Guardar plan/recibos corresponde al backend operativo; ledger durable
  y proceso completo de despliegue no implementados. Final observado mantiene
  transactions NOT_PROBED/data NOT_ASSESSED/activation DISABLED.
- Seis escenarios Mongo añadidos al opt-in existente (ahora **36 preparados/
  compilados, NO ejecutados con esta versión**): no cambios, índice faltante,
  colección+índices faltantes, deriva, TTL bloqueante y duplicados sin reparar.
  Fixtures DDL/datos solo en SU namespace si se autoriza futuro ensayo. Allowlist/
  parser/transporte sin ampliar; monitor añade create, sin payloads. No se
  atribuyen los 102 Mongo del 48 al aplicador nuevo.

Validación: focalizada inicial **1 suite/32 pruebas aprobadas, 3.92 s**. Añadidas
dos pruebas de creación concurrente ajena y ack sin catálogo final esperado.
Regresión seleccionada habitual animal/interface, animal-transfer, user/interface,
medical-document: **105 suites/1927 pruebas aprobadas, 37.952 s**, incluye 34
nuevas con metadata/DDL simulados. Build, compilación de TODOS los arneses y ESLint
de cinco TypeScript correctos. Recuento AST 36 sin importar/ejecutar suite.
Ocho suites globales heredadas siguen como deuda; no se afirma suite global verde.
Prettier y git diff --check correctos; ocho archivos revisados y 137 enlaces
locales comprobados, cero rotos/conflictos/espacios finales.

Compatibilidad: callers/HTTP/DTO/latencia/éxitos/errores intactos, incluido PUT
animal primitivo; sin ajustes frontend por este bloque. Schemas/índices declarados,
autoCreate/autoIndex, scripts y dependencias conservados. Sin Mongo/S3/AWS/Docker
reales, migración, despliegue, commit/push o nuevo MD. Objetivo exacto/independiente,
nameHistory, guarda inicial/V1 y recuperación previa intactos. Transferencia
deshabilitada e INCOMPLETE/NOT_ASSESSED; sin cierre remoto/retención/corte de negocio.

Siguiente: autorización específica del entorno propuesto para **108 casos**:
el usuario respondió «Solo dejarlo preparado»; no se autoriza ni ejecuta el ensayo.
Mongo 8.0.34 de caché por digest, contenedor animalrecord-indexes-mongo-test-43f8804,
replica set animalrecord_indexes_test de un miembro en 127.0.0.1:27018/tmpfs.
Crear/quitar índices/una colección y duplicados solo en fixtures propios; registrar
versiones/resultados/limpieza exacta y retirar el contenedor. No se inspeccionó
infraestructura en el 49 ni se reutiliza permiso del 48. Luego integración conjunta
foto/diario con selección operativa explícita; otros escritores, retención/corte,
commit de negocio, OTP/solicitudes/notificaciones e histórico final pendientes.
Contrato, uso y propuesta en [verificación](./animal-media-promotion-verification.md).

### Subbloque 50: enlace opcional compartido al ciclo de confirmación

2026-10-28 America/Bogota, base `0d75b3f`, rama esperada/árbol limpio y commits
comprobados. El ensayo del 49 sigue preparado por decisión del usuario.

- [AnimalMediaUploads](../src/context/animal-media/application/animal-media-uploads.ts)
  admite [puerto opcional](../src/context/animal-media/domain/media-promotion-confirmation-runner.ts)
  implementado por la factoría AWS existente. Ausente conserva promote/seal.
  Presente exige contexto backend para ticket ordinario no sellado, captura antes
  de await, fija fuente y delega al ciclo con IDs nuevos. No vuelve a promote/seal
  tras error. Sin ticket, migrado/legacy y sellado conservan sus guardas y rutas;
  no se atribuye cobertura global. Correlación interna inmutable en error sin causa
  cruda/URLs/IDs públicos, sin ledger durable ni autorización de replay.
- Pruebas de ambos callers: solo actualizan referencias tras éxito; ante fallo
  no mutan ficha/diario ni borran foto anterior. Nest resuelve puerto presente/
  ausente sin módulos externos. Dos recorridos con SDK/handler reales y HTTP
  simulado llegan a MATCH+sello transaccionales en persistencia simulada, conservan
  permisos y MAY_RUN. Revalidada exclusión de correlación privada del error HTTP.

Validación: focalizada **3 suites/99 pruebas, 23.5 s**; primer intento no ejecutó
pruebas por EPERM de caché Jest, repetición fuera del sandbox aprobada. Tras cuatro
pruebas adicionales de callers, regresión seleccionada habitual:
`npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`
**106 suites/1958 pruebas, 53.373 s**, 31 nuevas. Build, compilación de todos los
arneses y ESLint de siete TypeScript correctos. Ocho suites globales heredadas
siguen como deuda separada; no se afirma suite global verde.
Prettier y git diff --check correctos; 181 enlaces locales comprobados, cero rotos.

Compatibilidad/límites: puerto sin provider en módulos actuales, sin flags/env,
dependencias, DDL, índices o arranque nuevos. DTO/éxitos vigentes (incluido PUT
animal primitivo) intactos; comportamiento al seleccionar y ajustes de retries
centralizados en [guía frontend](./frontend-animal-transfer-foundations.md).
Sin Mongo/S3/AWS/Docker reales, migraciones, despliegue o commit/push; no se usó
ninguna autorización previa. Ensayo de 108 casos continúa SIN autorización.
INCOMPLETE/NOT_ASSESSED, guarda inicial/V1, nameHistory y recuperación previa
intactos; no prueba retención, fin remoto, rollback, corte estable o commit de negocio.
Siguiente: preparar ensamblado/selección verificables sin activar provider real;
validar aplicador con autorización específica antes de la integración operativa.

### Subbloque 51: selección y ensamblado explícitos, sin activación

2026-10-28 America/Bogota, base `c8293dd`, árbol limpio y rama/commits comprobados.

- [Helper de provider](../src/app/animal-media/media-promotion-confirmation.provider.ts)
  con selección backend cerrada CURRENT/PROMOTION_ROWS_V1, sin modo implícito/env.
  CURRENT no depende de Mongo/configuración. El otro modo captura configuración
  y exige binding aportado; un fallo aborta la preparación, sin fallback.
- [Ensamblado](../src/context/animal-media/infrastructure/prepare-media-promotion-confirmation.ts)
  con cuatro modelos/conexión existentes; comprueba estado/Db/nombre/cliente y
  colecciones Mongoose/nativas, inspecciona requisitos y revalida tras await/antes
  de cada confirmación. Usa los mismos modelos para la persistencia del ciclo.
  No abre/init conexiones/modelos, DDL/DML/sesiones o clientes S3 al preparar.
  No resuelve credenciales anticipadamente. Error interno sanitizado de arranque;
  deriva posterior INPUT/UNAVAILABLE. Inspección NO es fence del catálogo, prueba
  de datos/transacciones/servidor autenticado o permiso de envío; no reconsulta
  índices por llamada. Cambios de esquema requieren coordinación operativa.

Validación final: regresión seleccionada habitual animal/interface, animal-transfer,
user/interface y medical-document, **107 suites/2002 pruebas aprobadas, 37.545 s**,
incluidas 44 nuevas. Nest aislado, metadata/persistencia simuladas y sockets
prohibidos: configuración/target erróneos, deriva durante/después de inspección,
handles de otra base/colección, contexto/configuración capturados y journal sin
marca rechazado aun con metadata satisfactoria. Primera regresión 107/1997 pasó;
cinco casos/refuerzo del handle nativo motivaron la repetición final. Build,
compilación de todos los arneses y ESLint de tres TypeScript correctos. Ocho suites
globales heredadas siguen como deuda; no se afirma suite global verde.
Prettier/git diff --check correctos; 150 enlaces locales comprobados, cero rotos.

Compatibilidad/límites: helper fuera del grafo activo, sin import/registro en
AnimalMediaModule/AppModule, sin flags/dependencias/índices/arranque nuevos. DTO,
éxitos/errores/latencia activos intactos, incluido PUT animal primitivo; no requiere
ajustes frontend adicionales al contrato del 50. Sin Mongo/S3/AWS/Docker reales,
migraciones, despliegue, commit/push o nuevos MD. Los 108 casos del 49 continúan
preparados y NO autorizados; 102 del 48 son históricos. INCOMPLETE/NOT_ASSESSED,
guarda inicial/V1, nameHistory y recuperación previa intactos. Corte estable,
retención, fin remoto y commit conjunto de negocio siguen pendientes.
Siguiente: extender arnés opt-in al ensamblado sin ejecutarlo, antes de registrar
provider real; cualquier ensayo/activación requiere revisión del entorno y alcance.

### Subbloque 52: arnés del ensamblado/selección preparado sin ejecución Mongo

2026-10-28 America/Bogota, base `904713f`, rama/referencia origin local coincidentes,
árbol limpio y cinco commits comprobados, sin fetch/descarte.

- Doce escenarios del selector Nest + AnimalMediaUploads + ciclo añadidos al
  arnés de confirmación existente: foto/diario, CURRENT, target/modelos/handles
  incorrectos, índice faltante sin reparación/fallback, journal sin marca, deriva
  durante/después de inspección, copia incierta y retry PUT con permisos separados.
  Ahora **48 casos compilados, NO ejecutados contra Mongo**. Dos clientes y namespace
  propio por caso conservados; sin ampliar allowlists/comandos o iniciar AppModule/.env.
  Pausas acotadas, restauración de handles, cierre Nest y drenaje de promesas.
- Observador de fixture valida scope/ticket/IDs separados y captura contexto
  inmutable del backend. Antes de cada PUT exige permiso persistido visible desde
  el otro cliente del efecto/dispatcher capturados, sin reutilizar delegación.
  No modifica producción, concede permisos ni atribuye cierre remoto. CURRENT usa
  puerto antiguo simulado, no prueba su transporte real ni cobertura global.

Validación sin conexión: regresión seleccionada habitual animal/interface,
animal-transfer, user/interface y medical-document: **107 suites/2013 pruebas
aprobadas, 41.593 s**, incluidas 11 guardas nuevas. Los 48 Mongo NO están incluidos.
Build, compilación de todos los arneses y ESLint de tres TypeScript correctos;
Prettier y git diff --check correctos. AST estático contó 48 sin importar suite.
Opt-in forzado a 0: globalSetup rechaza explícitamente antes de conectar, npm exit 1
esperado; repetido fuera del sandbox tras EPERM de caché. Ocho suites globales
heredadas siguen como deuda separada; no se afirma suite global verde.

Compatibilidad/límites: sin cambios HTTP/DTO/éxitos (incluido PUT animal primitivo),
arranque, frontend, schemas/índices de producción o dependencias. Sin Mongo/S3/AWS/
Docker reales, migración, despliegue, commit/push o nuevos MD. No se ejecuta el
aplicador. INCOMPLETE/NOT_ASSESSED, guarda inicial/V1 y nameHistory intactos;
no se aplican referencias/propietario/períodos/eventos ni retención/corte estable.

Siguiente: ensayo conjunto de **120 casos (48+23+28+21)** solo tras autorización
específica posterior. Los 108 anteriores quedaron preparados por decisión del usuario;
la ampliación NO autoriza infraestructura. Propuesta actualizada de contenedor/
topología/operaciones y limpieza en [verificación](./animal-media-promotion-verification.md).
No activar provider real hasta validar aplicador/ensamblado; 102 resultados del 48
siguen siendo históricos. Otros escritores, retención, commit de negocio y flujo
OTP/solicitudes/notificaciones/histórico final siguen pendientes.

### Subbloque 53: OTP de transferencias, bloque funcional HTTP/persistencia/transporte

2026-10-28 America/Bogota, base `433014c`, rama/referencia origin local coincidentes,
árbol inicialmente limpio. Se priorizó funcionalidad independiente del ensayo S3
pendiente, con focalizadas durante implementación y una regresión amplia al cerrar.

- [Servicio](../src/context/animal-transfer/application/transfer-otp.ts) y tres POST
  autenticados de emisión/reenvío/verificación en TransferOtpModule, importado por
  AnimalTransferModule. Scope/destino del perfil; EMAIL/PHONE usan UserCodeSender,
  SMS/SNS y SMTP existentes, con contexto opcional para intención/TTL del mensaje.
  Social no tiene envío OTP efectivo en registro y se rechaza explícitamente;
  pendiente integración, sin fallback o éxito ficticio. No muta verificación,
  códigos de registro/reset, contraseñas o tokens de login.
- Código criptográfico de seis dígitos, bcrypt; prueba aleatoria de 32 bytes,
  solo digest persistido ligado a propósito/actor/desafío. Una fila por usuario
  en animal_transfer_otp (_id string), CAS/revisión/mayoría, intentos reservados
  antes de comparar, fechas y cuotas. Reenvío invalida prueba anterior. Pendiente
  de entrega no verifica; error no autoriza reenvío automático ni prueba rollback.
  Si se pierde respuesta de activación puede existir READY; si se pierde proof
  no se recupera repitiendo verify. Callbacks viejos pueden entregar mensajes
  tardíos, pero no activar una revisión reemplazada; no se atribuye cancelación AWS.
- [Persistencia](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-otp.ts):
  expiración también mediante $$NOW en Mongo. Consumo exige sesión activa del mismo
  cliente y actualiza la prueba en ESA sesión; aún falta el caller que cree solicitud
  junto al consumo, con idempotencia y validaciones de negocio. Sin TTL/índices
  adicionales/autoCreate/autoIndex o inicializador. La primera emisión puede crear
  la colección ordinaria por CRUD; _id es su unicidad por actor. No auditoría histórica
  completa de entregas ni límite demostrado de envíos físicos/retries del SDK.
- Política técnica configurable: VERIFICATION_CODE_EXPIRATION_MINUTES vigente
  (default 15), TRANSFER_OTP_PROOF_MINUTES=10, TRANSFER_OTP_MAX_ATTEMPTS=5,
  TRANSFER_OTP_RESEND_SECONDS=60, TRANSFER_OTP_MAX_SENDS=3 y
  TRANSFER_OTP_WINDOW_MINUTES=15. Enteros positivos; cuota global por usuario,
  no se evade cambiando canal. Defaults técnicos, sin definir vencimiento/cancelación
  de solicitudes. Registrar requisitos/privilegios de colección antes de desplegar;
  Atlas/Lightsail no se configuran al publicar la imagen.

Validación final: `npm test -- --runInBand test/animal/interface test/animal-transfer test/user/interface test/medical-document`
**110 suites/2049 pruebas aprobadas, 36.084 s**, incluye 36 nuevas de aplicación,
HTTP/Swagger y adaptadores con persistencia/SMTP/SNS simulados. Carreras de emisión/
verificación/reenvío, cuotas, expiración, contacto/actor ajeno, canales ausentes,
respuesta de activación perdida, propósito/consumo/sesión y compatibilidad de mensaje
de registro cubiertos. Focalizadas previas 3/33, 7.46 s; tres casos posteriores en
la regresión final. Build, ESLint de 14 TS y compilación de todos los arneses correctos.
Prettier y git diff --check correctos; 202 enlaces locales comprobados, cero rotos.
Ocho suites globales heredadas siguen como deuda; no se afirma suite global verde.

Compatibilidad: tres rutas nuevas; contratos/errores/retries centralizados en
[guía frontend](./frontend-animal-transfer-foundations.md). Registro/reset conservan
contratos/mensajes sin contexto y PUT animal conserva éxito primitivo. Retirados
logs de OTP y causas crudas SNS; error HTTP genérico previo se conserva. Sin Mongo,
SMTP/SNS/S3/AWS/Docker reales, migración, despliegue, commit/push o nuevos MD.
Consumo real/transacciones del OTP aún NO validados contra Mongo; 120 casos de
medios siguen preparados y sin autorización, no incluyen OTP. Guarda inicial/V1,
nameHistory, recuperación previa y promoción desactivada intactos.

Siguiente funcional: solicitud pendiente idempotente + consumo OTP transaccional,
antes de aceptación/cambio de propietario. No inventar máximo de animales,
vencimiento/cancelación o ubicación histórica. Social y validación real de entregas/
Mongo pendientes; agrupar prueba real con caller de negocio tras autorización.

### Subbloque 54: crear y consultar solicitudes pendientes con consumo OTP atómico

2026-10-28/29 America/Bogota. Base `618fb3b`, rama/origin local coincidentes,
sin fetch y árbol limpio al iniciar; reanudación sobre cambios propios preservados.

- [Servicio](../src/context/animal-transfer/application/transfer-requests.ts), DTO,
  módulo y controller: POST /animal-transfers con Idempotency-Key UUID por actor,
  selección normalizada sin orden, destinatario/motivo y prueba OTP. 201 nueva/200
  replay del mismo contenido; 409 otra intención o exclusividad por animal. GET
  entrantes/salientes y detalle paginado para participantes, solo identificación
  del animal/estado, sin expediente o evidencia técnica. Nombre/motivo conservados.
- [Adaptador](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-requests.ts)
  snapshot/primary/majority con una sesión para consumo OTP, fuentes cercadas y
  negocio completo: solicitud, ítems, claim _id=animalId, dos notificaciones/outbox
  locales y evento. Iteración secuencial y bulk/insertMany ordenados, sin copias/envíos
  dentro de tx. Valida existencia de participantes/motivo activo y set completo de
  animales propios activos/control coherente; conserva compatibilidad legacy-active.
  No añade máximo de animales. Desactivación/cambio de dueño/retiro de participantes
  compiten con escrituras reales de fence opcional transferRequestRevision sin default
  en usuario/motivo/animal/control; matched sin modified no autoriza commit.
- Unicidad de solicitud/ítem/claim/evento mediante _id deterministas. Otro claim
  activo aborta todo; no usa transferLock/activeWrites ni bloquea ediciones pendientes.
  Liberación de exclusividad requiere futura decisión terminal transaccional, sin
  recuperación por edad/error. Recibo de negocio idempotente resuelve replay aun
  tras consumo/vencimiento OTP; error de red/commit incierto no se convierte aquí
  en éxito por observación. Unicidad conocida puede releer recibo; en error incierto
  devuelve 503 sanitizado y exige mismo key/body en reintento explícito.
- Nuevos schemas sin TTL/autoCreate/autoIndex. POST exige observar primario replica
  set con sesiones y las seis colecciones ordinarias existentes: animal_transfers,
  animal_transfer_items, animal_transfer_active_items, notifications,
  notification_outbox y animal_transfer_events. No crea colecciones/índices o migra
  al arrancar; ausentes falla antes de tx/consumo. Se declararon cinco índices de
  consulta no únicos (dos solicitudes, uno de ítems, uno de avisos y uno de outbox);
  _id propio conserva unicidad. Revisar opciones/índices/privilegios, rendimiento y
  transacciones antes de preparar el entorno real. Metadata NO es fence del catálogo
  ni prueba de integridad/disponibilidad continua. Sin instalador general aún.

Validación: focalizadas de aplicación/HTTP primero 2 suites/25 pruebas (13.845 s);
focalizadas de adaptador/HTTP 2/21 (10.639 s) tras corregir tipos del doble y bulk,
y adaptador 1/8 (8.463 s) después de reforzar modifiedCount. No se ejecutó Mongo:
driver/tx simulados y fixture serializada no acreditan rollback/concurrencia reales.
Regresión única de cierre habitual animal/interface, animal-transfer, user/interface,
medical-document: **113 suites/2086 pruebas aprobadas, 64.07 s**, incluye 37 nuevas.
Build, ESLint de 18 TS y compilación de todos los arneses correctos. Los ocho fallos
globales heredados siguen como deuda; no se afirma suite global verde.
Prettier y git diff --check correctos; 205 enlaces locales comprobados, cero rotos.

Compatibilidad: /recipients, OTP y demás éxitos HTTP, especialmente PUT animal
primitivo, conservados. Proyecciones explícitas excluyen contadores/proof/hash/
versiones de propiedad del expediente; ningún cambio médico/IA. Impacto/retries/
cursores/requisitos operativos centralizados en [frontend](./frontend-animal-transfer-foundations.md).
Sin Mongo/S3/AWS/Docker/SMTP/SNS reales, DDL/migración, despliegue, commit/push o MD
nuevo. Los 120 escenarios preparados de medios NO cubren OTP/solicitudes y siguen
sin autorización; 102 resultados del 48 históricos. Guarda inicial/V1, nameHistory,
recuperación previa y promoción desactivada intactos. No cambia dueño/períodos,
aplica referencias o demuestra retención/corte estable/fin remoto.

Siguiente bloque funcional: bandeja/contador/leído de avisos locales con permisos;
worker/dispositivos/push y decisiones siguen pendientes. Preparar ensayo conjunto
de OTP + solicitud/rollback/carreras/índices con autorización específica antes de
uso productivo; no reutilizar permisos previos. Social, vencimiento/cancelación,
máximo de animales y ubicación histórica permanecen abiertos según su alcance.

### Subbloque 55: bandeja, contador y marcado de notificaciones leídas

2026-10-29 America/Bogota, base `f1677ee`, rama/origin local coincidentes, árbol
limpio al iniciar y commits comprobados, sin fetch/descarte.

- [Servicio](../src/context/notification/application/notifications.ts) con listado
  por fecha descendente/ID de desempate, cursor opaco ligado a usuario, lookahead
  y proyección explícita. Valida identidad/tipos/orden y campos de salida: datos
  ajenos/corruptos o recuento inseguro devuelven 503, nunca vacío/cero ficticio.
- [Adaptador](../src/context/notification/infrastructure/mongo-notifications.ts)
  filtra userId y tipos SENT/RECEIVED actuales en cada consulta/escritura. Lecturas
  primary/majority, página con collation simple/maxTimeMS 5000. PATCH solo escribe
  readAt si null/ausente, sin upsert y con mayoría; un cero-match normal permite
  devolver fecha previa por lectura propia. Error de escritura no dispara esa
  consulta ni se convierte en éxito: 503 y reintento explícito del mismo aviso.
  Primera fecha conservada ante repetición; ajeno/inexistente devuelven mismo 404.
- [Controller](../src/app/notification/notification.controller.ts) autenticado con
  GET /notifications, GET /notifications/unread-count y PATCH /notifications/{id}/read;
  no-store, Swagger, DTO estrictos y body vacío del PATCH. Módulo registrado desde
  AnimalTransferModule. Reutiliza modelo/colección/IDs de avisos del 54, con alias de
  tipo hacia dominio notification. Índice no único userId/readAt declarado, sin
  instalar o cambiar autoCreate/autoIndex/TTL. No escribe solicitudes, ítems,
  claims, OTP o outbox. Sin nuevas colecciones, inicializador, worker o envío.

Validación: focalizadas **3 suites/33 pruebas, 9.967 s**; servicio/adaptador reales
con controlador de datos simulado y HTTP/Swagger aislados, sin conexión Mongo.
Permisos de dos usuarios, paginación empatada/cursor ajeno, contador, marcado
concurrente/repetido, proyección/datos corruptos, respuesta de escritura perdida y
errores sanitizados cubiertos. Concurrencia/ack de la fixture son simulados, no
evidencia de Mongo/red real. Regresión única de cierre habitual animal/interface,
animal-transfer, user/interface y medical-document: **116 suites/2119 pruebas
aprobadas, 62.844 s**, incluye las 33 nuevas. Build, ESLint de 11 TS y compilación
de todos los arneses correctos. Ocho suites globales heredadas siguen como deuda;
no se afirma suite global verde.
Prettier y git diff --check correctos; 209 enlaces locales comprobados, cero rotos.

Compatibilidad: contratos de solicitud/OTP y éxitos previos (incluido PUT animal
primitivo) intactos. Leer no acepta/rechaza, libera exclusividad o retira pendientes;
lista/contador no forman snapshot conjunto. Impacto/retries/cursores en
[guía frontend](./frontend-animal-transfer-foundations.md). Sin Mongo/S3/AWS/Docker/
SMTP/SNS reales, migración/DDL, despliegue, commit/push o nuevos MD. Los 120 casos de
medios preparados no cubren solicitudes/bandeja y siguen sin autorización. Guarda
inicial/V1, nameHistory, recuperación previa y promoción desactivada intactos.

Siguiente funcional: registro/baja de dispositivos por usuario e instalación, con
rotación y aislamiento entre cuentas, antes de worker push. Revisar configuración
Firebase/APNs con el frontend cuando corresponda; no configurarla automáticamente.
Validación integrada real de OTP/solicitudes/bandeja/índices pendiente de entorno
específico autorizado. No aceptación o traspaso hasta cerrar retención/corte/negocio.

### Subbloque 56: registro, rotación y baja de instalaciones para push

2026-10-29 America/Bogota, base `c67bd7f`, árbol limpio y rama/origin local/commits
comprobados sin fetch. No registro previo de dispositivos o logout HTTP efectivo.

- [Servicio](../src/context/notification/application/notification-devices.ts) y
  controller GET/PUT/DELETE /notification-devices/{installationId}, registrado en
  NotificationModule. Bearer + credencial local de 32 bytes base64url canónico,
  solo hash con dominio/instalación en DB; UUID no concede permiso por sí solo.
  Mutaciones con If-Match revisión entre comillas e Idempotency-Key UUID. Solo
  último recibo exacto puede repetirse; intento anterior/cambiado falla sin adopción.
  GET con credencial permite conciliar sin revelar cuenta ajena/token/hash.
- [Persistencia](../src/context/notification/infrastructure/mongo-notification-devices.ts):
  notification_devices (_id instalación) y notification_device_tokens (_id hash
  token) en una tx snapshot/primary/majority. CAS de fila y claim de generación;
  baja borra token/claim pero conserva tombstone/revisión. Cambio explícito de
  cuenta con credencial/revisión; DELETE de cuenta anterior no retira la nueva.
  Duplicado de token en otra instalación aborta, sin apropiación automática. Fallo
  de claim aborta rotación; incongruencias no se reparan por edad/error. Unicidad
  conocida puede resolverse solo con recibo exacto; error de red/commit devuelve
  incertidumbre sin consultar/adoptar éxito automáticamente.
- Requiere dos colecciones ordinarias ya preparadas y primario replica set con
  sesiones; no abre conexiones, ejecuta DDL o inicializa datos. Índice no único
  userId/state declarado, sin instalar, autoCreate/autoIndex false y sin TTL. Token
  select:false por defecto; solo fila ACTIVE guarda valor, respuesta usa allowlist.
  FCM declarado no valida token/proyecto ni hardware; no SDK/cuenta nueva o envío.
  Invalidez reportada por proveedor y revalidación por revisión pertenecen al worker
  futuro. Baja/logout no revoca tokens de login ni cancela permisos/envíos concedidos;
  cliente debe conciliar baja offline/incierta antes de asumir desasociación.

Validación: focalizadas **3 suites/43 pruebas, 11.322 s**, más tres guardas de
credencial canónica en la regresión final. Aplicación/HTTP/Swagger y contrato de
adaptador; driver/tx serializados simulados, sin demostrar Mongo real/red/FCM.
Alta concurrente, rotación, token compartido, cambio de cuenta, DELETE/PUT atrasados,
baja repetida, rollback simulado de claim, ack perdido y secreto ausente/incorrecto
cubiertos. Regresión única habitual animal/interface, animal-transfer, user/interface,
medical-document: **119 suites/2165 pruebas aprobadas, 54.611 s**, incluye 46 nuevas.
Build, ESLint de 9 TS y compilación de todos los arneses correctos. Ocho suites
globales heredadas siguen como deuda; no se afirma suite global verde.
Prettier y git diff --check correctos; 212 enlaces locales comprobados, cero rotos.

Compatibilidad: rutas/cuerpos previos, especialmente PUT animal primitivo, intactos.
Sin cambios de OTP, solicitudes, bandeja, propiedad/períodos o capturas. Credencial/
headers/revisiones/reinstalación/logout y límites de conciliación centralizados en
[frontend](./frontend-animal-transfer-foundations.md). Sin Mongo/S3/AWS/Docker/FCM/
APNs reales, DDL/migración, despliegue, commit/push o nuevos MD. Los 120 de medios
siguen preparados sin autorización y no cubren estos módulos. Guarda inicial/V1,
nameHistory, recuperación previa y promoción desactivada intactos.

Siguiente funcional: procesador persistido de outbox y entregas por generación,
puerto de proveedor simulado y errores/invalidación condicionados, sin dispatch
real automático. Configuración Firebase/APNs y pruebas reales necesitan su propio
alcance/entorno autorizado; ensayos Mongo integrados aún pendientes. Decisiones,
retención/corte estable/commit de negocio y traspaso efectivo siguen pendientes.

### Subbloque 57: procesamiento interno de outbox y entregas por dispositivo

2026-10-29 America/Bogota, base `a2f927e`, rama esperada/origin local coincidentes,
árbol limpio y últimos commits comprobados sin fetch. Sin activar infraestructura.

- [Procesador](../src/context/notification/application/notification-push.ts) explícito,
  sin scheduler/proveedor registrado. `work` acota expansión y entregas por lote;
  `expand`/`run` permiten trabajo puntual. Política técnica obligatoria: presupuesto
  1–100 intentos, espera 1 s–24 h; pruebas usan 3/30 s, sin fijar política productiva.
- [Persistencia](../src/context/notification/infrastructure/mongo-notification-push.ts):
  outbox nuevo declara DEVICE_REVISION_V1 y revisión cero en la tx de solicitud.
  Anteriores sin marca no se adoptan. Fan-out paginado/cursor/CAS y entregas deterministas
  outbox/instalación, ligadas a cuenta/revisión/hash. No snapshot global, retarget de
  una entrega antigua ni backfill de instalaciones posteriores al recorrido.
- Grant exige binding vigente/claim y escritura real pushRevision en el dispositivo,
  CAS de entrega e intento MAY_SEND juntos en tx snapshot/primary/majority. Solo el
  retorno nuevo con commit reconocido entrega token efímero al puerto fuera de tx.
  Intento previo/ack perdido no se reconstruye ni reenvía por edad/lease/error.
  Un permiso reconocido tampoco demuestra inicio. SDK/transporte aún inexistente
  deberá acreditar un solo envío físico por intento, sin retries ocultos.
- Respuesta e invalidación condicional comparten tx. Cada intento conserva evidencia;
  otro permiso solo tras rechazo reintentable RESPONDED persistido y espera/presupuesto.
  Excepción/respuesta desconocida = UNKNOWN; ACCEPTED no demuestra entrega/lectura.
  RECORDED es estado local de respuesta, no cierre remoto. Error de persistir respuesta
  deja permiso incierto; no hay recuperación automática de MAY_SEND/UNKNOWN.
  INVALID_TOKEN solo deshabilita revisión/hash/cuenta esperados, incrementa revisión
  y retira claim exacto; rotación/logout/cambio de cuenta posteriores quedan intactos.
  Conservar recibo de cliente no autoriza reactivar token rechazado: replay devuelve
  estado vigente; nuevo token requiere nueva intención/revisión explícita.
- Módulo de persistencia fuera del grafo, sin endpoints/SDK/FCM/APNs/temporizadores.
  Requiere seis colecciones ordinarias y replica set con sesiones; dos nuevas:
  notification_push_deliveries/notification_push_attempts. Índices declarados,
  autoCreate/autoIndex false, sin TTL, instalación/migración o conexiones de arranque.
  Nuevos campos internos opcionales sin defaults retroactivos. Token raw no entra
  en filas de entregas/intentos; payload solo notificationId/transferId/recipientId.

Validación: focalizadas iniciales **2 suites/40 pruebas, 10.642 s**; cuatro casos
adicionales incluidos en regresión única habitual de cierre: **121 suites/2209 pruebas
aprobadas, 57.138 s**, 44 nuevas. Procesador y adaptador reales con almacenamiento/
proveedor simulados: fan-out/cuentas, competencia serializada, rotación/baja,
permisos/respuestas/ack perdidos simulados, rollback/fences, presupuesto y evidencias.
No prueban concurrencia/rollback/red Mongo real ni comportamiento físico FCM/SDK.
Build, compilación de todos los arneses, ESLint de 13 TS, Prettier y git diff --check
correctos; 215 enlaces locales comprobados, cero rotos.
Ocho suites globales heredadas siguen como deuda, sin afirmar suite global verde.

Compatibilidad: éxitos HTTP anteriores, especialmente PUT animal primitivo,
intactos. Cambio interno del outbox y posible DISABLED tras proveedor documentados
en [frontend](./frontend-animal-transfer-foundations.md). Bandeja/OTP/solicitud/propiedad
no dependen del proveedor; transferencia completa continúa deshabilitada. Sin
Mongo/S3/AWS/Docker/FCM/APNs reales, migraciones, despliegue, commit/push o nuevos MD.
Los 120 de medios permanecen preparados, no autorizados y no cubren push/OTP/solicitudes.

Siguiente funcional: respuesta que rechaza todos los animales con autorización del
destinatario, versión/idempotencia y liberación de claims/evento/avisos atómicos;
aceptación continúa bloqueada hasta resolver retención/corte/commit de negocio.
Antes de activar worker: validación Mongo integrada y adaptador/configuración FCM
con alcance/entorno propios, sin activar automáticamente o asumir retries seguros.

### Subbloque 58: rechazo total del destinatario y consultas coherentes

2026-10-29 America/Bogota, base `7a1bbfb`, rama esperada/origin local coincidentes,
árbol limpio y últimos commits comprobados sin fetch.

- POST /animal-transfers/{id}/decisions: destinatario autenticado, Idempotency-Key
  UUID y `{ expectedVersion, acceptedAnimalIds: [] }`. Selección no vacía falla 409
  sin decisiones parciales o llamadas de aceptación. Sin OTP adicional para rechazar.
  Recibo en solicitud; repetición exacta 200 sin efectos nuevos. Versión/operación
  distinta tras decisión 409; no transformar resultado incierto en éxito automático.
- CAS escrito en solicitud PENDING/versión/destinatario; conjunto persistido completo
  de ítems PENDING y claims exactos, incluidos extras, verificados antes de liberar.
  Solicitud/ítems REJECTED, versión/fecha/recibo, eliminación solo de claims de ese
  conjunto, evento y dos avisos/outbox comparten snapshot/primary/majority y sesión.
  Cualquier incoherencia aborta sin reparación. No escribe animales/controles/OTP,
  copia S3, propiedad/períodos ni retira tokens/bloqueos. Futuras decisiones deberán
  competir con este CAS; snapshot leído no concede autorización de commit.
- Lista añade status PENDING/REJECTED opcional; sin filtro conserva alcance/cursor
  previo. Detalle lee resumen e ítems en un snapshot por página, ahora con preflight
  de las seis colecciones/replica set y posible 503. Cursores nuevos ligados a versión;
  antiguos sin versión solo válidos en versión 1. Cambio de versión da 409 para recargar.
- Reutiliza módulos/seis colecciones: ningún modelo o colección nuevos. Índice
  claims.transferId declarado, sin instalar, campos de recibo sin default/backfill.
  Tipo TRANSFER_REQUEST_REJECTED integrado en bandeja/contador/leído y puerto push
  simulado. No modifica readAt ni los avisos/outbox originales.

Validación: focalizadas iniciales **5 suites/81 pruebas, 27.716 s**. Regresión única
de cierre habitual animal/interface, animal-transfer, user/interface, medical-document:
**122 suites/2254 pruebas aprobadas, 49.794 s**, 45 nuevas. Cobertura de permiso del
destinatario, versión/idempotencia, selección no vacía, rollback/ack perdido simulados,
competencia serializada, claims extra/ajenos, nueva solicitud y replay anterior,
cursores/versiones, HTTP/Swagger y avisos. Build/compilación de todos los arneses
correctos. ESLint de 15 TS, Prettier y git diff --check correctos; 216 enlaces
locales comprobados, cero rotos. Pruebas con simulación, no evidencian
concurrencia/rollback/red Mongo real.
Ocho suites globales heredadas siguen como deuda; no afirmar suite global verde.

Compatibilidad/ajustes centralizados en [frontend](./frontend-animal-transfer-foundations.md):
REJECTED/decidedAt/tipo nuevo, confirmación de rechazo de todo el conjunto, no derivar
selección vacía de errores/paginación, refrescar card PENDING/bandeja y conciliar
503 sin cambiar intención. POST de creación repetido puede devolver el estado actual
REJECTED; no crea otra solicitud. Éxitos anteriores/PUT animal primitivo conservados.
Sin Mongo/S3/AWS/Docker/FCM/APNs reales, migraciones, despliegue, commit/push o nuevos
MD. Los 120 de medios siguen sin autorización y no prueban estos flujos. Guarda
inicial/V1/nameHistory/recuperación previa intactos; aceptación continúa bloqueada.

Siguiente: arnés opt-in integrado de los flujos nuevos, con simulación de proveedor
y namespaces propios; preparar/revisar entorno antes de pedir autorización de ejecución.
No activar push real ni aceptación hasta cerrar sus validaciones y prerrequisitos.

### Subbloque 59: arnés integrado de solicitud, rechazo y notificaciones

2026-10-29 America/Bogota, base `6e60c55`, rama esperada y referencia origin local
coincidentes, árbol limpio/commits comprobados sin fetch. Solo soporte de prueba y
esta actualización del plan; src y contratos frontend intactos, sin nuevos MD.
Actualización posterior: ejecutado y corregido en el 60; el alcance de preparación
y los resultados siguientes describen la entrega original del 59.

- [Suite](../test/animal-transfer/integration/transfer-flow.mongo.integration.ts):
  **39 casos preparados y compilados, NO ejecutados contra Mongo**. Servicios y
  adaptadores reales con dos clientes independientes. OTP/correos/SMS usan transporte,
  lookup de cuenta y hasher sintéticos; generación/verificación de prueba y persistencia
  del flujo reales. Reloj de aplicación controlado, $$NOW del servidor real cuando se
  ejecute. No signup/HTTP/AppModule/.env ni SDK de push/AWS o bootstrap de infraestructura.
- Cubre índices/unicidad/sin TTL, flujo completo hasta rechazo y avisos, consumo OTP/
  fences/registros en una tx, rollback tardío, pruebas/códigos concurrentes, claims
  activos/extra/ausentes, decisión/versiones/replay, snapshot antiguo sin fence, lectura
  de avisos, rotación/logout/cambio de cuenta, fan-out y permisos/respuestas push.
  Proveedor simulado exige permiso nuevo reconocido desde el segundo cliente antes
  de cada llamada; reintentos con permisos separados y sin recuperación por edad/error.
  Pérdida de acuse de aplicación DESPUÉS de commit reconocido: no fallo de red,
  UnknownTransactionCommitResult, entrega real, SDK retry ni evidencia de cierre remoto.
- [Fixture](../test/animal-transfer/integration/support/transfer-flow-mongo-fixture.ts)
  reutiliza parser local estricto, monitor de metadatos y drenaje de promesas del arnés
  base. Namespace aleatorio `animalrecord_flow_test_<uuid sin guiones>` por caso;
  marcador propio y allowlist exacta de 16 colecciones (15 modelos + marcador), sin
  ampliar allowlists previas. Verifica modelos antes de DDL; crea índices solo ahí.
  Limpieza verifica nombre/marcador/colecciones, drena operaciones/barreras y borra
  únicamente su DB; confirma ausencia con listDatabases filtrado por ese nombre antes
  de cerrar ambos clientes. Ante incoherencia no borra ni adivina reparación.

Comandos (el check no conecta y compila todos los arneses):

```text
npm run test:integration:transfer-flow:check
npm run test:integration:transfer-flow
```

Ejecución requiere autorización específica Y `TRANSFER_FLOW_MONGO_TESTS=1` más
`TRANSFER_FLOW_MONGO_TEST_URI`. Sin fallback a MONGO_URI/.env, Atlas, credenciales,
DB suministrada por el operador, hosts remotos u opciones arbitrarias. npm test no
incluye esta suite; listTests descubre solo ella. Opt-in forzado a 0 rechazado antes
de conectar (npm exit 1). No se activó opt-in ni se ejecutó infraestructura.

Validación sin conexión: nueva suite de guardas (35 pruebas en regresión final),
parser/propiedad/allowlists/limpieza/drenaje/descubrimiento y conteo por AST de los
39 escenarios sin evaluar sus hooks. Focalizada inicial 1/34, 6.093 s; caso posterior
de limpieza satisfactoria incluido en regresión única habitual: **123 suites/2289
pruebas aprobadas, 39.848 s**. Build, compilación de todos los arneses y ESLint de
6 TS correctos. Focal final tras silenciar log de limpieza del doble: **1 suite/35
pruebas, 4.743 s**, sin repetir regresión por un cambio solo de log en prueba.
Prettier/git diff --check correctos; 93 enlaces locales del plan, cero rotos.
Los 39 Mongo NO están en estos
resultados. Los logs de limpieza de dobles no acreditan namespaces Mongo reales.
Ocho suites globales heredadas continúan como deuda separada.

**Entorno concreto autorizado posteriormente para el intento 60**: inspeccionar
Docker Desktop local y abrirlo en segundo plano si está cerrado; contexto local `desktop-linux`.
Contenedor nuevo `animalrecord-flow-mongo-test-6e60c55`, imagen Mongo **8.0.34** solo
si sigue en caché con digest
`sha256:4a4ab5d4834207389e0d7270fac988e21ffedccecba77991a552f755df229907`, sin descargas.
Replica set de un miembro `animalrecord_flow_test`, host **127.0.0.1:27018**, datos
tmpfs, URI `mongodb://127.0.0.1:27018/?replicaSet=animalrecord_flow_test&directConnection=true`.
Ejecutar únicamente los 39 casos nuevos: crean índices/datos sintéticos, incluyen
drop de una colección solo de prueba y drop/verificación de cada namespace propio;
retirar ese contenedor al cerrar. Registrar motor/contexto, puerto/topología,
versiones Node/npm/Mongo, resultados y ausencia de cada DB/contenedor. Disponibilidad
actual al preparar el 59 NO inspeccionada (intento posterior registrado abajo). Si cambia contexto/host, está ocupado el puerto, falta imagen
o ya existe el nombre, detenerse sin reutilizarlo ni arrancar otro entorno. Excluye
Mongo existente 27017, Atlas, S3/AWS/SMTP/SNS/FCM/APNs, migraciones/despliegues y los
120 escenarios de medios anteriores. No integrar provider real ni habilitar aceptación
por el mero éxito de este ensayo; faltan retención/corte/commit e infraestructura push.

### Intento 60: ensayo autorizado detenido antes de Mongo

2026-10-29 America/Bogota, misma rama/HEAD `6e60c55`, cambios del 59 conservados sin
commit. El usuario autorizó exactamente el contenedor/39 casos/limpieza descritos
arriba, incluido inicio de Desktop. No autoriza reparar/restablecer Docker.

- Docker Desktop inicialmente cerrado; iniciado en segundo plano. Contexto actual
  `desktop-linux`, endpoint local `npipe:////./pipe/dockerDesktopLinuxEngine` comprobado.
  CLI no consiguió obtener info/status del motor. Log de arranque del Desktop
  **4.44.3** a las **18:39:30 -05:00**: `initializing Inference manager` falla al
  acceder/eliminar `AppData/Local/Docker/run/dockerInference` con `The file cannot
  be accessed by the system`; Desktop informa error inesperado y necesita cerrarse.
- Node **v20.18.0**, npm **11.0.0**. Motor/versión Mongo/digest en caché no verificados;
  puerto 27018 y nombre no llegaron a revalidarse fuera del sandbox. Consultas CLI
  de este intento finalizaron con error, sin dejar ensayos en marcha.
- **0 de 39 escenarios ejecutados**; no se emitió docker run ni se activó opt-in,
  conectó Mongo o creó namespace de prueba. No hay recursos creados por el ensayo
  que limpiar; ausencia global de contenedores/namespaces no comprobable vía un motor
  no disponible. No se efectuó reset, reparación, borrado de archivos Docker,
  descarga, migración o acceso a Atlas/27017/AWS/S3/servicios externos.

Detención conforme al procedimiento ante entorno no disponible. Mantener evidencia
del 59 (123/2289 sin conexión y 39 compilados) separada de una ejecución Mongo que
no ocurrió. Sin cambios de código/contrato ni repetición de pruebas por registrar
este bloqueo. Próximo: Docker debe volver a arrancar; después revalidar las mismas
condiciones y retomar el ensayo bajo su autorización existente. Si requiere reparar
Docker o modificar entorno/alcance, obtener autorización específica antes de actuar.

### Subbloque 60: ejecución Mongo autorizada y correcciones del arnés

Reanudado el 2026-10-29 cuando el usuario confirmó Docker operativo, bajo la misma
autorización de entorno/39 casos; tras el intento inicial detenido descrito arriba.
Misma rama/HEAD `6e60c55`, preservados cambios del 59 sin commit. Resultado y
limpieza por namespace en [evidencia JSON](./validation/transfer-flow-mongo-60.json).

- Contexto `desktop-linux`, endpoint local npipe verificado; Docker Engine **28.3.2**,
  Mongo **8.0.34**, digest en caché aprobado (sin pull), replica set
  `animalrecord_flow_test`, un primario en **127.0.0.1:27018**, sesiones 30 min.
  Node **20.18.0**, npm **11.0.0**, Mongoose **8.21.0**, driver Mongo **6.20.0**.
  Contenedor autorizado `animalrecord-flow-mongo-test-6e60c55`, ID
  `16eab309bae9d1ea77c071cdafac838a1146f8f0fbe47bc740ea50b4faacd78d`;
  tmpfs /data/db 1024 MiB y /data/configdb 64 MiB, caché WiredTiger 0.25 GiB.
- Primera pasada: **9 aprobados/30 fallidos, 15.464 s**. Diagnóstico focalizado:
  **1 fallido/38 omitidos, 3.486 s**. Driver 6.20 resuelve opciones de bulkWrite dos
  veces y convierte el timeout global heredado del cliente en timeout de operación
  incompatible con el timeout de withTransaction. Solo este arnés omite CSOT global,
  como AppModule; conserva tx 15 s, socket 10 s, conexión/selección 3 s y mayoría.
  Hook protegido en fixture base conserva por defecto 15 s para todos los anteriores.
  No actualizar dependencias, debilitar fences ni retirar el deadline transaccional.
- Segunda pasada: **25 aprobados/14 fallidos, 39.339 s**. Reloj congelado del arnés
  anterior al createdAt real dejaba entregas aún no vencidas para enviar. Corregido a
  reloj que avanza + offset explícito; política técnica de prueba 3 intentos/30 s.
  Tercera pasada: **39/39 aprobados, 15.265 s**. Eliminado diagnóstico temporal.
  Ningún cambio en src, negocio, estados, contratos HTTP o activación de módulos.
- Las **118 DB distintas** (39+1+39+39) tienen registro individual de ausencia tras
  limpieza; consulta final en ese Mongo devuelve cero namespaces flow. Verificada
  identidad/digest/labels antes de parar/eliminar exclusivamente el contenedor.
  Ausencia del contenedor y puerto 27018 sin listener comprobados a las
  **19:10:37 -05:00**. No se tocó Mongo 27017, Atlas, otros contenedores o volúmenes.

Validación de cierre: build/compilación de todos los arneses y ESLint de **7 TS**
correctos. Regresión seleccionada única tras las correcciones: **123 suites/2291
pruebas aprobadas, 62.406 s**; dos guardas añadidas (CSOT y reloj), 37 en la suite
del arnés. Separada de los 39 Mongo reales. Ocho suites globales heredadas siguen
como deuda; no afirmar suite global verde. Prettier/git diff --check correctos;
220 enlaces locales en los cuatro documentos comprobados, cero rotos. JSON revisado:
118 nombres únicos, ausencia de namespaces/contenedor y puerto liberado registrados.

Límites: datos mínimos sintéticos; lookup de cuenta/hash/correo/SMS/push simulados.
Servicios/adaptadores y transacciones Mongo reales de un nodo/dos clientes; no
HTTP/signup, failover/red, FCM/APNs/S3/AWS reales, cancelación remota ni cierre S3.
Ack perdido es observación de aplicación ocultada DESPUÉS del commit reconocido,
no UnknownTransactionCommitResult. El ajuste de CSOT no prueba clientes que lo
habiliten globalmente; revisar esa compatibilidad si se cambia la configuración.
Transferencias completas/aceptación/push real permanecen deshabilitados; no hay
migraciones/despliegues/commit/push. Los 120 casos de medios no se ejecutaron ni
quedan autorizados por este resultado. Autorización del 60 utilizada y cerrada.

Siguiente: preparar proceso versionado de requisitos/índices y verificación operativa
del flujo nuevo (15 colecciones), sin instalarlos al arrancar o migrar Atlas por
defecto. Integración FCM, retención/corte y commit de propiedad siguen pendientes.

### Subbloque 61: requisitos e índices operativos del flujo

2026-10-29 America/Bogota, base `0b2baf7`, rama esperada/árbol limpio/últimos commits
comprobados. Sin operaciones reales Mongo/Docker/Atlas o instalación de índices.
Actualización posterior: los 44 casos se ejecutaron en el 62; los límites y pruebas
sin conexión siguientes describen la implementación original del 61.

- [Manifiesto V1](../src/context/animal-transfer/domain/transfer-flow-mongo-requirements.ts)
  fijo y congelado: 15 colecciones, 38 índices (incluidos los 15 _id nativos).
  Se contrasta con schemas en tests, sin derivar requisitos dinámicamente del entorno.
  Usuarios/animales/control/catálogo de motivos son SHARED: faltantes bloquean, no
  fabricar colecciones vacías, sembrar datos o crear sus índices desde este operador.
  Las otras 11 son OWNED: solo colección ordinaria/índices declarados faltantes.
- [Inspector](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-flow-readiness.ts)
  recibe Db ya seleccionado y target explícito {databaseName, replicaSet}; no conecta
  ni lee .env/AppModule. Solo hello/listCollections/listIndexes del manifiesto y la
  opción client.timeoutMS, sin leer documentos, duplicados, tokens o credenciales.
  Reporta falta/conflictos de opciones, TTL, unique desconocido, nombre reservado
  incompatible, collation/colección no revisada, topología o CSOT global incompatible
  con bulkWrite/withTransaction en driver 6.20. No elimina, repara o declara esos
  casos aptos. Conserva transactions NOT_PROBED, data NOT_ASSESSED y activation DISABLED.
- [Operador](../src/context/animal-transfer/application/transfer-flow-index-maintenance.ts):
  prepare produce plan congelado/hash ligado a DB/replica set/manifiesto/acciones y
  bloqueos, sin escribir. apply exige target/plan revisados, captura entrada, reinspecciona
  antes/entre/después y ejecuta serialmente solo adiciones del manifiesto. Una llamada
  por instancia, errores saneados y lista de acciones reconocidas; fallo de DDL queda
  UNCERTAIN, sin retry/adopción/rollback ni borrado de duplicados o índices conflictivos.
  Un hash revisado no autentica al operador ni autoriza infraestructura: puerto interno
  de confianza, sin endpoint/CLI conectado, provider de arranque o módulos registrados.
- [Adaptador DDL](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-flow-index-maintenance.ts)
  reconstruye claves/opciones desde identidades fijas; rechaza opciones suministradas
  por caller, acciones arbitrarias o SHARED. Mayoría, collation simple y commitQuorum
  majority para índices, maxTimeMS 60 s/CSOT de operación 65 s. No transacción DDL,
  lock entre operadores, ventana de mantenimiento o cierre remoto acreditado: una
  reinspección es observación y puede quedar obsoleta antes del siguiente comando.
  Cambiar requisitos/opciones/roles requiere revisar versión y nuevo plan; no habilita
  automáticamente aceptación/push, permisos de datos o despliegue Lightsail/Atlas.

Validación: focalizadas **4 suites/88 pruebas, 6.442 s** con metadatos/DDL simulados.
Cobertura de declaraciones, sparse/unique/nativo, topología/CSOT, vistas/TTL/opciones,
límites SHARED/OWNED, planes/target/inmutabilidad, deriva, incertidumbre/errores y
lectura solo de metadatos. Regresión seleccionada única de cierre: **126 suites/2342
pruebas aprobadas, 46.153 s**, 51 nuevas frente a 123/2291. Build, compilación de
todos los arneses y ESLint de 10 TS correctos. Prettier/git diff --check correctos;
183 enlaces locales en tres documentos comprobados, cero rotos.
Ocho suites globales heredadas siguen como deuda; no afirmar suite global verde.

Arnés integrado ampliado **39 → 44 escenarios preparados/compilados, sin ejecución
Mongo**: inspección conforme, índice propio faltante, colección propia faltante,
índice compartido ausente sin reparación y rechazo real de unique con duplicados
sintéticos sin borrado/retry. Mismo opt-in/namespace/allowlist; cinco métodos nuevos
NO cubiertos por el ensayo 60. Su autorización se utilizó y cerró. Los 120 casos
de medios siguen aparte, sin autorización. No hubo migración o infraestructura real.

Compatibilidad: ninguna ruta/body/éxito HTTP cambia (incluido PUT animal primitivo),
sin consultas nuevas en los endpoints existentes; mismos 503/preflights. Guía frontend
aclara que conformidad técnica no activa transferencias. Sin reinterpretar nameHistory,
levantar guarda inicial, convertir V1 o modificar recuperación de permisos inciertos.

Ensayo propuesto al preparar el 61, **autorizado y completado después en el 62**: verificar Docker Desktop local/contexto
desktop-linux; contenedor nuevo `animalrecord-flow-mongo-test-0b2baf7`, Mongo 8.0.34 de
caché/digest ya documentado, sin pull, rs de un miembro animalrecord_flow_test en
127.0.0.1:27018 y tmpfs. Ejecutar únicamente los 44 casos; incluye crear/quitar índices
(también un índice de users SOLO en su namespace sintético), quitar/recrear una
colección propia y duplicados sintéticos para un índice rechazado. Limpiar/verificar
cada DB propia y retirar ese contenedor. No asumir disponibilidad actual; detenerse
si cambia contexto/host, falta imagen, existe nombre o está ocupado puerto. Excluye
27017/Atlas/servicios externos, migraciones de aplicación, despliegues y los 120 de
medios. Antes de aplicar en un entorno de aplicación: autorización específica, revisar
sources compartidas/datos/privilegios y ventana operativa; nunca DDL automático en startup.

### Subbloque 62: validación autorizada del inspector y operador de índices

2026-10-29 America/Bogota, base `0b2baf7`, misma rama y cambios pendientes del 61
conservados sin commit. Autorización específica del usuario para 44 casos, DDL/datos
de prueba y retirada del contenedor; no ampliada a aplicación/Atlas/otros ensayos.

- Contexto `desktop-linux`, endpoint local npipe, Docker Engine **28.3.2**, digest
  Mongo **8.0.34** en caché aprobado (sin descargas), rs `animalrecord_flow_test`
  con un primario/sesiones en **127.0.0.1:27018**. Node **20.18.0**, npm **11.0.0**,
  Mongoose **8.21.0**, driver **6.20.0**. Contenedor nuevo
  `animalrecord-flow-mongo-test-0b2baf7`, ID
  `4e61756dead837978499c3de7f0883b04d2998282dda811991196107eeb98269`.
  Tmpfs /data/db 1024 MiB y /data/configdb 64 MiB, caché WiredTiger 0.25 GiB;
  puerto/nombre/contexto/imagen revalidados antes de crear, sin modificar otros entornos.
- `npm run test:integration:transfer-flow`: **1 suite/44 pruebas aprobadas, 16.342 s**,
  primera pasada, sin fixes de src/tests. Además de los 39 escenarios anteriores:
  manifiesto de 15 colecciones/38 índices observado conforme; índice propio faltante
  creado con plan revisado; colección propia/índice reconstruidos sin sembrar negocio;
  ausencia de índice compartido bloquea sin reparación; unique rechazado por duplicados
  sintéticos conserva datos y devuelve incertidumbre sin retry. El índice users se
  quitó SOLO dentro de una DB sintética del arnés, nunca en una BD de aplicación.
- **44 namespaces distintos**, cada uno con ausencia confirmada por el fixture;
  consulta final en ese Mongo devuelve cero namespaces flow. Identidad/labels/digest
  comprobados antes de parar/eliminar exclusivamente ese contenedor; ausencia del
  contenedor y puerto 27018 libre confirmados a las **19:58:28 -05:00**. Detalle
  por DB y hashes SHA-256 de los cuatro archivos de implementación y la suite en
  [evidencia JSON](./validation/transfer-flow-mongo-62.json).

No se modificó código ni se repitieron build/regresión por registrar un ensayo sin
fixes: se conservan los resultados del 61 (build/check/lint y **126/2342, 46.153 s**),
separados de estos 44 Mongo. Ocho suites globales heredadas continúan como deuda.
Prettier/git diff --check correctos; 185 enlaces locales en tres documentos, cero
rotos. JSON validado y hashes de implementación/suite coincidentes tras el ensayo.
Sin commit/push o despliegue.

Alcance: Mongo real de un miembro y dos clientes, lookup de cuenta/hash/correo/SMS/
push simulados; no HTTP/signup, failover/red, Atlas, Mongo 27017, AWS/S3/FCM/APNs
reales o migración de aplicación. Reinspección de metadatos no adquiere fence,
lock de mantenimiento, permiso de commit/dispatch ni acredita datos de negocio.
La incertidumbre de efectos previos y la aceptación/push deshabilitados se conservan.
No ejecutados ni autorizados los 120 de medios. Autorización del 62 utilizada y cerrada.

Siguiente concreto: entrada operativa prepare/apply independiente de AppModule y
seeders, que requiera destino y plan revisados; preparar/probar sin conexión antes de
autorizar cualquier uso real. No hacer del arranque del contenedor un instalador de
índices, configurador de Atlas o habilitador de transferencias.

### Subbloque 63: entrada operativa prepare/apply independiente del arranque

2026-10-29 America/Bogota, base `f764303`, rama esperada/origin local/árbol limpio y
últimos commits comprobados sin fetch. Reanudación durante desarrollo en el mismo
HEAD conservando archivos pendientes; no hubo infraestructura real.
Actualización posterior: los 47 escenarios se ejecutaron en el 64; las referencias
a preparación/no ejecución siguientes corresponden a la entrega original del 63.

- [CLI](../src/operations/transfer-flow-indexes.cli.ts) compilada a
  dist/operations/transfer-flow-indexes.cli.js y script npm `ops:transfer-flow`, sin
  prestart/predeploy, AppModule, Nest bootstrap, seeders o `.env`. Importarla no ejecuta.
  Help y entradas inválidas no construyen/conectan clientes. Disponible en dist y
  dependencias productivas existentes, sin instalar paquetes o alterar Docker/workflow.
- [Flujo](../src/operations/transfer-flow-operation.ts): modos obligatorios prepare/apply;
  destino `{databaseName, replicaSet}` obligatorio, sin defaults de aplicación.
  URI SOLO en `TRANSFER_FLOW_OPERATION_MONGO_URI`, nunca argv/log/resultados ni fallback
  a MONGO_URI/variables del arnés. Se captura antes de I/O. prepare lee metadatos y
  emite `TRANSFER_FLOW_REVIEW_V1`: target/endpoints sin credenciales, plan V1 y reviewId
  SHA-256 sobre su contenido completo. No writes. Archivo humano revisable, no permiso
  autenticado ni prueba de identidad del servidor. SRV liga nombre de servicio;
  DNS/topología pueden cambiar, por lo que no acredita un cluster inmutable.
- apply exige archivo local íntegro/reviewId explícito y `--execute`, valida/reconstruye
  contra manifiesto vigente antes de conectar y liga seeds/SRV/TLS/directConnection.
  Credenciales pueden rotar sin modificar ese vínculo. Reinspección/hash de plan previos
  a DDL, serialización y límites del operador 61 intactos; no lock contra otro operador,
  rollback/retry automático, repair de fuentes compartidas o activación de negocio.
- [Conexión nativa](../src/operations/transfer-flow-mongo-connection.ts): cliente driver
  independiente, no modelos Mongoose/bootstrap. Opciones URI en allowlist: replicaSet,
  tls, authSource, authMechanism (DEFAULT/SCRAM-SHA-256/SCRAM-SHA-1), retryWrites=false,
  w=majority, appName, directConnection y readPreference=primary. Sin TLS inseguro,
  CSOT global u opciones adicionales; URI con DB distinta/conflictos/espacios rechazada.
  Credenciales con caracteres reservados deben venir URL-encoded. Soporta mongodb y
  mongodb+srv, este último con descubrimiento al abrir; NO se contactó Atlas/DNS real
  en pruebas. Pool 2, selección/conexión 3 s/socket 10 s, retries de driver desactivados;
  límites de metadatos/DDL del 61 conservados. Logging de todos los componentes driver
  off explícito, incluso si el entorno intenta habilitarlos; sin monitor de comandos.
- Lectura del archivo local regular (sin symlink/directorio/UNC/URL), máximo 1 MiB,
  límite antes y durante lectura y cierre del stream. La CLI no crea/sobrescribe archivos
  de revisión: la redirección queda a cargo del operador. Resultado escrito solo tras
  cerrar cliente, incluido fallo de apertura; error de cierre exit 6 conserva resultado
  conocido sin convertirlo en rollback. Errores saneados sin URI/documentos/excepciones
  raw; acknowledgedActionIds/ddlMayHaveRun preservan progreso o incertidumbre.

Uso posterior, **solo en entorno autorizado** (placeholders, no comandos ejecutados):

```text
npm run build
npm run --silent ops:transfer-flow -- --help
npm run --silent ops:transfer-flow -- prepare --database-name <DB> --replica-set <RS>
npm run --silent ops:transfer-flow -- apply --database-name <DB> --replica-set <RS> --review-file <JSON_REVISADO> --review-id <reviewId> --execute
```

Configurar URI dedicada mediante el mecanismo seguro del entorno, sin ponerla en
línea de comandos ni commit. prepare ya conecta/lee metadatos y requiere autorización
específica, aunque no haga DDL. Capturar stdout JSON con UTF-8, sin banner npm: en
PowerShell usar `--silent`, comprobar `$LASTEXITCODE` y guardar con
`Set-Content -Encoding utf8` en archivo nuevo; no aplicar si exit es distinto de 0.
En prepare, 3 significa informe BLOCKED revisable, sin autorización de apply.
Revisar target/seeds/servicio/TLS/acciones/bloqueos, registrar revisión y mantener
identidad/privilegios/ventana de mantenimiento del entorno. No transportar URI con
credenciales dentro del documento. `reviewId` no reemplaza el planId interno ni firma
la aprobación; copiar el reviewId superior del documento completo. Interrupción/
terminación del proceso durante apply también conserva incertidumbre: no demuestra
rollback ni cancelación remota. Cambio de estado/
plan/deployment exige preparar/revisar de nuevo, no actualizar hashes para reintentar
una intención antigua. SATISFIED/NO_CHANGES no acredita datos, transacciones o negocio.

| Exit | Significado |
| --- | --- |
| 0 | Help/prepare apto o apply reconocido; revisar mode/status, no implica activación |
| 2 | Argumentos/URI/review/target inválidos; sin DDL de esa invocación |
| 3 | Bloqueo o plan cambiado; revisar progreso, puede haber acciones anteriores reconocidas |
| 4 | Resultado DDL incierto/no confirmado; no asumir rollback ni reenviar automáticamente |
| 5 | Conexión/inspección no disponible; si hubo pasos previos, conservar su evidencia |
| 6 | Cierre/entrada no confirmados; resultado conocido incluido cuando existe |

Validación focal final: **2 suites/43 pruebas, 5.126 s**, enteramente sin conexión:
argumentos/env/plan/review tamper/target/deployment, progreso incierto y cierre, captura
antes de await, URI/SRV sin DNS, logs off y archivos temporales propios eliminados.
Primeros intentos corrigieron parametrización Jest, tipo interno de opción de logs y
rechazo de espacios en URI; no se debilitó validación para pasar. Build y compilación
de todos los arneses correctos, ESLint de 7 TS correcto. Ejecutable compilado probado
con npm: help 0/JSON HELP e inválido 2/INPUT, sin abrir clientes. Regresión seleccionada
única de cierre: **128 suites/2385 pruebas aprobadas, 42.512 s**, 43 nuevas frente
a 126/2342. Los 47 casos Mongo NO forman parte de estos resultados. Ocho suites
globales heredadas siguen como deuda separada; no afirmar suite global verde.

Cierre estático del 63: Prettier/git diff --check correctos; 187 enlaces locales
en los tres documentos afectados comprobados, cero rotos. Sin nuevos MD.

Arnés **44 → 47**, compilado sin ejecutar nuevos casos: cliente standalone con
prepare/review/apply de un índice propio, cambio de plan entre prepare/apply y bloqueo
por fuente compartida ausente. Usa URI local validada y Db por caso ya existentes,
un cliente nativo temporal adicional que runFlowOperation cierra; lectura de review
en estos casos es un puerto sintético, no subprocess/OS shell. Mismos namespace y
allowlist; no ampliar evidencia de los 44 ejecutados del 62 a estos tres casos nuevos.

Compatibilidad frontend: sin cambios de rutas/cuerpos/errores HTTP, ni consultas o
DDL en arranque. Proceso operativo no es pantalla/acción Flutter ni habilita OTP
social, aceptación/push o históricos. Sin migración, despliegue, commit/push, servicios
externos, operaciones Mongo/Docker/Atlas/S3/AWS reales o nuevos MD.

Ensayo propuesto al preparar el 63, **autorizado y completado después en el 64**: Docker Desktop/contexto desktop-linux,
contenedor nuevo `animalrecord-flow-mongo-test-f764303`, Mongo 8.0.34 por el digest
documentado en caché (sin pull), rs un miembro animalrecord_flow_test, 127.0.0.1:27018
y tmpfs. Ejecutar 47 casos, mismos DDL/duplicados/índice users exclusivamente en DB
sintéticas, limpiar/verificar cada namespace y retirar ese contenedor. No asumir
disponibilidad: detenerse por contexto/host/imagen/puerto/nombre incompatibles. Excluye
Atlas/27017/servicios externos, migraciones de aplicación/despliegues y los 120 de medios.
La autorización del 62 fue utilizada y cerrada; el 64 recibió autorización específica antes de
inspeccionar/iniciar Docker o activar opt-in. El comando real de producción requiere
su propio target/privilegios/revisión/autorización, no se activa al subir la imagen.

### Subbloque 64: validación autorizada del cliente operativo standalone

2026-10-29 America/Bogota, misma rama/HEAD `f764303`, cambios del 63 conservados sin
commit. Autorización específica para 47 casos/entorno/DDL sintético/limpieza; no ampliada
a base de aplicación, Atlas, otros ensayos o servicios externos reales.

- Revalidado contexto `desktop-linux`, endpoint local npipe, Docker Engine **28.3.2**;
  imagen Mongo **8.0.34** por digest documentado ya en caché, sin descargas. Replica
  set `animalrecord_flow_test`, un primario con sesiones en **127.0.0.1:27018**.
  Node **20.18.0**, npm **11.0.0**, Mongoose **8.21.0**, driver Mongo **6.20.0**.
  Contenedor nuevo `animalrecord-flow-mongo-test-f764303`, ID
  `6ac35e3f4a8bb3621b8b944fc206fbf3d2f8f71db126c59d085a282333db227b`;
  tmpfs /data/db 1024 MiB y /data/configdb 64 MiB, caché WiredTiger 0.25 GiB.
- `npm run test:integration:transfer-flow`: **1 suite/47 pruebas aprobadas, 18.633 s**,
  primera pasada, ningún fix de código/tests. Nuevos: runFlowOperation prepara/revisa/
  aplica un índice propio usando cliente driver nativo, devuelve conflicto sin DDL
  si cambia el plan y bloquea sin crear una fuente compartida ausente. Cliente temporal
  independiente cerrado por invocación; resto de fixture con dos clientes existentes.
  Puerto readReview suministra texto sintético en estos casos; no subprocess CLI
  conectado, no redirección/archivo/OS completo contra Mongo. Smoke del ejecutable
  compilado y lectura de archivos reales sin conexión conservan evidencia del 63.
- **47 namespaces distintos** con ausencia confirmada individualmente por fixture;
  consulta final en ese Mongo devuelve cero namespaces flow. Identidad/labels/digest
  verificados antes de parar/eliminar únicamente ese contenedor; ausencia del
  contenedor y puerto 27018 sin listener confirmados a las **20:32:29 -05:00**.
  [Evidencia JSON](./validation/transfer-flow-mongo-64.json) conserva cada namespace y
  hashes SHA-256 de CLI/runner/connector, manifiesto/operador y suite ejecutados.

Sin cambios de código: no repetir build/regresión por cerrar el ensayo. Se conserva
el resultado del 63 (**128/2385, 42.512 s**, build/check/lint correctos) separado de
estos 47 Mongo. Ocho suites globales heredadas siguen como deuda. Prettier y
git diff --check correctos; 189 enlaces locales en tres documentos, cero rotos.
JSON validado, 47 nombres únicos y hashes de implementación/suite coincidentes.
Sin commit/push o despliegue.

Límites: Mongo local de un miembro, datos mínimos/lookup cuenta/hash/correo/SMS/push
sintéticos; no HTTP/signup, failover/red, Atlas/27017 o AWS/S3/FCM/APNs reales. DDL/
duplicados/índice users exclusivamente dentro de sus DB sintéticas, no migración de
aplicación. Revisión de target/plan no autentica ni autoriza negocio, adquiere fence/
lock de mantenimiento o prueba cierre remoto. Guarda inicial/V1, incertidumbre y
aceptación/push deshabilitados intactos. Los 120 de medios no se ejecutaron ni quedan
autorizados. Autorización del 64 utilizada y cerrada; no presume disponibilidad futura.

Siguiente funcional: revisar reserva por ítem/solicitud y preparar enlace interno al
camino de aceptación según guardas de captura/retención/corte/commit existentes, sin
aplicar cambios de dueño o habilitar aceptación. Si se planifica medicina/IA, leer
primero su estrategia y documento técnico; no cancelar trabajos AWS por inferencia.

### Subbloque 65: candidato interno de aceptación desde la solicitud persistida

2026-10-29 America/Bogota. Base `f56308e`, rama esperada, origin local coincidente,
árbol limpio/últimos commits comprobados antes de editar; sin fetch o infraestructura.

Implementado:

- [Servicio interno](../src/context/animal-transfer/application/transfer-acceptance-preparation.ts)
  y [modelo puro](../src/context/animal-transfer/domain/transfer-acceptance-preparation.ts)
  enlazan destinatario/operación/versión/selección con el conjunto completo de
  ítems y claims persistidos. No se infiere una decisión de una página parcial.
  Identidades deterministas y hash de selección incluyen períodos y épocas
  propuestas; son diagnóstico, sin recibo/idempotencia durable o permiso.
  Cambiar la selección bajo la misma operación cambia el hash, no autoriza replay.
- [Adaptador Mongo](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-acceptance-preparation.ts)
  lee siete fuentes en una sola transacción snapshot/primary/majority, con tiempos
  acotados y proyecciones mínimas. Autoriza al destinatario antes de consultar las
  fuentes asociadas; pagina todos los ítems en lotes de 100 sin introducir un
  máximo de negocio. Exige replica set y colecciones ordinarias existentes,
  misma conexión/sesión; no crea, repara o instala índices. Cierra sesión y sanea
  fallos técnicos, conservando el error principal si el cierre también falla.
- Valida claims exactos y animales seleccionados activos/dueño/versión actuales,
  ausencia observada de lock/escritores y ventana de carga agotada. Distingue época
  ausente de cero y calcula la siguiente sin adquirirla. La hora de aplicación
  es solo diagnóstica: la adquisición futura debe revalidar con el reloj Mongo
  y filtros de escritura, nunca reutilizar esta lectura como fence.
- Conserva la guarda de captura inicial: versión 1 y exactamente un período ACTIVE
  del mismo dueño. No fabrica CLOSED, adopta preparaciones V1 o habilita capturas
  posteriores. Propone `ArchiveDefinition` desde ese período persistido; no llama
  `capture.start`. Un lock existente, incluso del mismo transferId, no se adopta:
  captura adquiere su reserva y requiere su cabecera persistida para reanudar.
- Consulta únicamente existencia de trabajo médico local no terminal con el
  predicado existente (terminales ACCEPTED/REJECTED/FAILED), sin filtro de dueño,
  datos clínicos, normalización, escritura o cancelación. Esos estados locales
  no prueban cierre de BDA/S3. No sustituye el preflight completo ni el corte estable.
- Módulo explícito fuera del grafo actual; schemas clonados sin autoCreate/autoIndex,
  sin proveedores de captura/reserva/copia o HTTP. Reutiliza siete colecciones;
  períodos y documentos médicos son fuentes adicionales respecto al manifiesto
  operativo de 15 colecciones, cuyo SATISFIED no certifica este lector.
  `transferRecordId` pasa a dominio manteniendo fórmula/exportación anteriores.

Validación: **52 pruebas nuevas en dos suites**, dominio y adaptador con dobles;
incluyen conjunto incompleto/ajeno, más de 100 ítems, autorización previa, lectura
antigua sin permiso, bloqueo existente no adoptado, guarda inicial, trabajo médico,
identidades y cierre/error saneado. Focalizadas finales **2/52, 7.42 s**. Regresión
seleccionada animal/interface + animal-transfer + user/interface + medical-document:
**130 suites/2437 pruebas aprobadas, 42.268 s**. Build, compilación de todos los
arneses y ESLint de nueve TS correctos. Pruebas sin conexión: los 47 casos Mongo
del 64 no cubren este adaptador. Ocho suites globales heredadas siguen separadas.
Prettier y git diff --check correctos; 257 enlaces locales revisados en los cinco
documentos afectados, cero rotos.

Compatibilidad/límites: sin rutas/cuerpos/errores públicos nuevos; selección no
vacía sigue devolviendo 409 sin efectos. No bloquea solicitudes pendientes, registra
decisiones/avisos, altera propietario/períodos ni ejecuta copias. Ninguna operación
real Mongo/S3/AWS/Docker, migración, commit/push o despliegue en este bloque.

Siguiente: inicio transaccional de aceptación con CAS del conjunto y reservas por
época, tras preflight completo de todos los seleccionados y antes de decidir
parcialmente. Resolver enlace explícito con la adquisición/cabecera de captura,
sin adoptar reservas arbitrarias ni autorizar commit a partir del candidato.

### Subbloque 66: inicio atómico interno de la respuesta con aceptación

2026-10-29, base limpia `cbd6667`, rama esperada y origin local coincidente, sin fetch.

- [Servicio](../src/context/animal-transfer/application/transfer-acceptance-start.ts)
  y [persistencia](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-acceptance-start.ts)
  reciben solo identidad/operación/versión/selección, nunca un candidato como permiso.
  Reutilizan el snapshot del 65 y validan destinatario vigente, conjunto completo,
  claims, propiedad/actividad, períodos iniciales y trabajo médico pendiente.
- En una tx snapshot/primary/majority se recorre la ficha, TODO el diario y TODOS
  los documentos aceptados, por páginas de 100, con los mapeos/invariantes de captura
  existentes. Comprueba registros sellados de foto/diario, sin S3 ni normalización
  médica. Es preflight local, no prueba cierre remoto ni sustituye un corte estable.
  Tx limitada a 15 s: expedientes grandes pueden denegarse sin cambios; falta
  validación de coste/rendimiento, no se introduce un máximo de animales de negocio.
- Escribe fences de destinatario/animales y adquiere TODOS los controles por CAS
  de dueño/versión/época, sin escritores y con ventana agotada según $$NOW. Registra
  la respuesta completa: solicitud PROCESSING, seleccionados PROCESSING, demás
  REJECTED; retiene y cerca claims seleccionados, libera exactamente los demás.
  Crea cabeceras COLLECTING/cursor inicial con su vínculo de reserva y fence de
  preparación, más evento REQUEST_ACCEPTANCE_STARTED, dentro de la misma tx.
  No adopta cabeceras/locks existentes. Un fallo de cualquier expediente/escritura
  aborta el conjunto, sin rechazos parciales o liberaciones compensatorias.
- [Recibo versionado](../src/context/animal-transfer/domain/transfer-acceptance-start.ts)
  inmutable en la solicitud liga entrada, selección, operación, versión y cabeceras/
  épocas con hashes. Repetición exacta solo lee ese recibo, aun si la reserva ya
  quedó obsoleta; no despacha, readquiere ni concede permiso. Cambios/recibos dañados
  fallan cerrado. Error de commit/cierre devuelve incertidumbre saneada, conservando
  reservas y datos que pudieron persistirse; no se infiere rollback o fin remoto.
- Módulo dinámico fuera del grafo, requiere resolver puro de URLs explícito; sin
  SDK/proveedor/worker. Reutiliza 12 colecciones, todas existentes/ordinarias; verifica
  unicidades relevantes y ausencia de TTL, sin DDL/autoCreate/autoIndex. No amplía
  el preparador operativo de 15 colecciones ni lo presenta como autorización nueva.
  Campos opcionales sin default/backfill en solicitud, ítem y claim; índices intactos.
  El rechazo existente deniega marcas de inicio incoherentes, sin limpiarlas.
- No ejecuta captureBatch/copias, cambia dueño/períodos/referencias o publica acceso.
  La cabecera persistida permite reanudar el contrato original de captura con su
  fence, sin llamar al camino que adquiere otro lock. Sin avisos/outbox nuevos de
  resultado: cierre por animal e integración operativa siguen pendientes.

Validación: 61 casos nuevos de adaptador/servicio con rollback optimista simulado,
17 puntos de fallo, conjunto parcial/completo, segundo expediente inválido, 101
entradas de diario, contadores, claims/cabeceras existentes, concurrencia, respuesta
perdida después de commit simulado y compatibilidad con captura. Un caso HTTP nuevo
valida PROCESSING, privacidad y rechazo de decisiones/filtro no habilitados.
Regresión seleccionada (mismo alcance del 65): **130 suites aprobadas/1 fallida,
2498 pruebas aprobadas/1 fallida, 46.854 s**. Único fallo: expectativa nueva exigía
writeConcern incompleto; corregido el assert, **1 suite/61 pruebas aprobadas,
6.513 s**. No cambió implementación ni se repitieron las otras 130 suites.
Build, check de todos los arneses y ESLint de 13 TS correctos; ocho suites globales
heredadas siguen como deuda. No prueba Mongo/majority/índices/carreras reales.
Prettier/git diff --check correctos; 268 enlaces locales en seis documentos, cero rotos.

Compatibilidad: enum de respuesta admite PROCESSING; conserva campos/éxitos HTTP
anteriores, incluido PUT animal. Recibos y referencias de captura quedan privados.
HTTP no invoca el inicio; selección no vacía sigue en 409, y un PROCESSING interno
no puede rechazarse de nuevo. Filtro continúa PENDING/REJECTED. Contrato/progreso en
la [guía frontend](./frontend-animal-transfer-foundations.md). Sin nuevas reglas
clínicas/OTP, migraciones, infraestructura real, commit/push o despliegue.

Siguiente: arnés opt-in separado del camino 65/66 con fuentes reales y carreras de
inicio/rechazo/escritores, rollback y conciliación; no extender la evidencia de los
47 casos del 64 a este código. Revisar entorno/alcance y solicitar autorización
específica antes de ejecutar. Después enlazar progreso por ítem; aceptación pública,
retención/corte/commit y recuperación operativa continúan pendientes.

### Subbloque 67: arnés opt-in del inicio de aceptación y continuidad de captura

2026-10-29, base limpia `344951d`, rama esperada y origin local coincidente, sin fetch.
Solo pruebas/scripts y este plan; runtime y contratos frontend del 66 intactos.
Actualización posterior: ensayo autorizado/completado en el 68; el alcance preparado
y la propuesta siguientes describen el cierre original del 67.

Preparado, **sin ejecutar Mongo**:

- [Suite de 45 escenarios](../test/animal-transfer/integration/transfer-acceptance.mongo.integration.ts)
  y [fixture](../test/animal-transfer/integration/support/transfer-acceptance-mongo-fixture.ts)
  usan servicios/repositorios Mongoose reales, dos clientes y barreras antes de
  consultas, sin fabricar resultados. Cubren candidato sin fence, inicio parcial/
  completo, 101 ítems/entradas, rollback en nueve puntos, médico pendiente/legacy,
  sellados sintéticos, guarda inicial/versión/carga/época, cabecera/lock no adoptados,
  commit reconocido con respuesta de aplicación perdida, error observado tras cerrar
  sesión real, replay, dos decisiones, rechazo en ambos órdenes, snapshot antiguo,
  ABA previo a inicio y escritores coordinados activos/terminados localmente.
- Captura Mongo sin archivos conserva nameHistory y reserva originales, avanza
  hasta COPYING, sin S3 o cambio de dueño. Un recibo viejo tras una invalidación
  administrativa sintética de época no habilita captura. No se presenta esa mutación
  como recuperación soportada ni se liberan reservas de cabeceras iniciadas.
- Dataset mínimo de solicitudes/prueba OTP ya persistidas: no ejecuta creación/
  verificación OTP, signup, HTTP o proveedores. Fotos/pins/recibos son sintéticos;
  errores de respuesta/cierre se inyectan DESPUÉS de resultados reales, sin simular
  red/failover/UnknownTransactionCommitResult o cierre remoto. Corte NOT_ASSESSED.
- [Guardas](../test/animal-transfer/integration/support/transfer-acceptance-mongo-safety.ts):
  opt-in/URI propios, parser loopback estricto reutilizado, namespace aleatorio
  `animalrecord_acceptance_test_<32 hex>` por caso y allowlist cerrada de 19 nombres
  (12 fuentes del inicio + entradas/archivos de captura, journal, motivos, avisos/
  outbox y marcador). Nada de .env/AppModule, fallback a URI de aplicación o arranque
  de infraestructura. Reutiliza monitor/drenaje y pérdida de respuesta del fixture
  base; verifica ownership antes de borrar y ausencia del namespace antes de cerrar
  clientes. No amplía ninguna allowlist anterior. CSOT global ausente como en la
  aplicación/arnés flow; mantiene límites de conexión/socket/transacción.
- Prepara DDL negativo solo en DB sintéticas: quitar colección/índice único y añadir
  TTL a un campo string para denegar requisitos, sin reparación. No instala requisitos
  en la aplicación ni amplía el operador de 15 colecciones. Sin migraciones.

Comandos: `npm run test:integration:transfer-acceptance` y
`npm run test:integration:transfer-acceptance:check` (el segundo solo compila TODOS
los arneses). Ejecución exige `TRANSFER_ACCEPTANCE_MONGO_TESTS=1` y
`TRANSFER_ACCEPTANCE_MONGO_TEST_URI` explícita; npm test no descubre integración.

Validación sin conexión: **6 suites/200 pruebas aprobadas, 10.456 s** (guardas nuevas,
guardas flow, inicio/lector con dobles, HTTP y captura). Guardas finales **1/36,
11.164 s**; AST cuenta 45 sin evaluar hooks. Compilación de todos los arneses/ESLint
de seis TS correctos. Descubrimiento real muestra solo la suite nueva; matriz de
configuraciones comprueba una suite distinta por comando. Con opt-in forzado a 0,
globalSetup rechaza antes de conectar: npm exit 1. No se repite regresión amplia o
build de runtime sin cambios; resultados del 66/evidencia histórica 47 casos del
64 no equivalen a ejecución de estos 45. Ocho suites globales heredadas separadas.
Prettier/git diff --check correctos; 114 enlaces locales del plan revisados, cero rotos.

Ensayo propuesto, **PENDIENTE de autorización específica**: inspeccionar Docker
Desktop local/iniciarlo en segundo plano si está cerrado y comprobar contexto
`desktop-linux`/endpoint local. Contenedor nuevo
`animalrecord-acceptance-mongo-test-344951d`, Mongo **8.0.34** por imagen en caché
`mongo@sha256:4a4ab5d4834207389e0d7270fac988e21ffedccecba77991a552f755df229907`,
sin descargas; replica set de un miembro `animalrecord_acceptance_test`, puerto
**127.0.0.1:27018**, tmpfs /data/db 1024 MiB y /data/configdb 64 MiB, caché WiredTiger
0.25 GiB. Solo los 45 escenarios, incluidos DDL negativo y alteraciones sintéticas
de controles dentro de sus namespaces; verificar limpieza y retirar exclusivamente
ese contenedor. Detenerse si cambia contexto/endpoint, falta imagen o puerto/nombre
están ocupados. No Atlas, Mongo existente 27017, servicios externos reales,
migraciones/despliegues ni ensayos anteriores (47 flow/120 medios). No se ha
inspeccionado Docker o comprobado disponibilidad actual de esa imagen/puerto.

Siguiente: autorizar/ejecutar ese alcance, registrar versiones/topología/resultados
y ausencia de cada namespace; después enlazar avance de captura por ítem conservando
fences originales. Aceptación pública, retención/corte y commit siguen pendientes.

### Subbloque 68: ensayo Mongo de aceptación y corrección de lectura por lotes

Misma base `344951d`, cambios del 67 conservados sin commit. Autorización expresa
del contenedor/45 casos descritos arriba; utilizada y cerrada. Solo Docker local
desktop-linux, Mongo 8.0.34 de caché/replica set de un miembro, 127.0.0.1:27018 y
tmpfs. Entorno, versiones, 93 namespaces, casos y hashes finales en la
[evidencia JSON](./validation/transfer-acceptance-mongo-68.json).

- Primera pasada: **44 aprobados/1 fallido, 26.086 s**, todos los namespaces ausentes.
  Diagnóstico de ese caso: **0/1, 5.426 s**. Claims >100 provocaba error real
  `cannot set maxTimeMS on getMore command for a non-awaitData cursor` con el CSOT
  de la transacción y driver 6.20. No era un límite de negocio ni fallo de S3.
- Corrección en lector compartido/inicio: paginación keyset de ítems, claims,
  animales, controles, períodos y diario/documentos aceptados mediante singleBatch.
  Solo página VACÍA termina el recorrido: una corta puede reflejar bytes del lote.
  Conserva ámbito original con $and al avanzar y rechaza identidades desordenadas.
  Mismo snapshot/sesión/fences y plazo de 15 s; sin quitar tiempos, usar opciones
  privadas del driver, actualizar dependencias o inventar un máximo de animales.
- El caso de 101 ítems ahora selecciona 101 animales con sus controles/períodos,
  cruzando todos los conjuntos; el diario contiene >16 MiB para producir lote corto
  por bytes y denegar el adjunto no sellado posterior, sin getMore transaccional.
  Nueva prueba sin conexión comprueba continuidad tras lote corto y filtros.
  Diagnóstico temporal retirado; errores públicos conservan saneamiento/incertidumbre.
- Focal Mongo tras corregir: **2/2, 8.027 s**; final completa **45/45, 22.255 s**.
  Captura sin archivos conserva nameHistory/reserva y llega a COPYING, sin cambiar
  dueño/períodos o conceder acceso. Servicios/repositorios Mongo y coordinación de
  escritores reales; solicitudes/OTP/pins/recibos S3 siguen sintéticos. Respuestas
  perdidas/cierre se observan después de operaciones reales reconocidas, no son
  red/failover/UnknownTransactionCommitResult ni prueba de cierre remoto.
- Limpieza: **45+1+2+45 = 93 DB únicas**, cada una verificada ausente. Consulta final
  del contenedor: cero namespaces del prefijo; identidad/labels/digest comprobados
  antes de parar/retirar únicamente `animalrecord-acceptance-mongo-test-344951d`.
  Ausencia del contenedor y puerto sin listener confirmadas **23:17:07 -05:00**.
  No Atlas/27017, servicios externos reales, migración de aplicación, despliegue,
  ensayos anteriores de 47 flow/120 medios o cambio de guardas iniciales/V1.

Validación de código: focalizadas **2 suites/77 pruebas, 11.788 s**; regresión
seleccionada de cierre **132 suites/2536 pruebas aprobadas, 43.906 s**, sin contar
los 45 casos Mongo dentro de ese resultado. Build y compilación de todos los
arneses correctos; ESLint de diez TS correcto. La interrupción del usuario no
dejó salida verificable del cierre anterior; se completó la corrida con resultado
JSON. No más regresiones amplias tras pasar. Ocho suites globales heredadas separadas.
Prettier/git diff --check correctos; 162 enlaces locales en tres documentos, cero
rotos. Evidencia JSON validada: 93 nombres únicos, 45 resultados finales y nueve
hashes de código coincidentes.

Compatibilidad: ninguna ruta/cuerpo/estado HTTP nuevo frente al 66; éxitos, PUT
animal, OTP, bandeja y reglas médicas intactos. Módulos siguen fuera del grafo;
los consumidores actuales no ejecutan estas lecturas nuevas. El futuro inicio
añade consultas por lote y puede denegarse al alcanzar su plazo de tx; 100 es
tamaño técnico de lote, no máximo de negocio. El contexto para frontend permanece
en su guía existente. Sin commit/push. Siguiente: avance de captura por ítem bajo
reserva/cabecera originales; aceptación pública, retención/corte estable, commit,
permisos históricos y recuperación operativa siguen pendientes.

### Subbloque 69: captura interna por ítem ligada a su decisión y revisión

2026-10-30 America/Bogota, base limpia `1bb6fb8`, rama esperada/origin local
coincidente; cambios conservados al retomar. Sin operaciones reales de infraestructura.

- [TransferItemCapture](../src/context/animal-transfer/application/transfer-item-capture.ts)
  ofrece advance/observe internos por destinatario, solicitud/ítem, operación de
  decisión, versión de solicitud y revisión esperada de captura. No recibe archiveId,
  época o un recibo como permiso: los resuelve desde el vínculo persistido del 66.
  Solo seleccionados PROCESSING, claim exacto y cabecera/reserva originales válidos.
- [Persistencia](../src/context/animal-transfer/infrastructure/persistence/mongo/mongo-transfer-item-capture.ts)
  usa seis colecciones existentes, misma conexión y tx snapshot/primary/majority
  acotada. Comprueba colecciones/índices únicos sin TTL, período inicial ACTIVE y
  ausencia de CLOSED; no crea/repara fuentes. Admisión nueva escribe CAS en
  solicitud/ítem/claim y fence de preparación del control en la MISMA tx. Contadores
  captureStepRevision opcionales sin default/backfill/índice; ausente distinto de cero,
  enteros seguros sin reciclaje. No cambia versión/estado/avisos de negocio.
- Después de reconocer admisión y cerrar sesión llama una vez a captureBatch,
  pasando expectativa inmutable de definitionHash/época/revisión. La captura existente
  la valida al releer ANTES de inspeccionar/añadir; si otro avanzó, deniega sin tomar
  su siguiente página. Si admisión ya observa revisión posterior o archivo sellado,
  devuelve progreso sin callback/fences nuevos. observe solo lee, sin adquirir fence.
- Progreso mínimo: fase/revisión/conteo, COLLECTING o CAPTURE_SEALED; reserva
  OBSERVED_ONLY, corte NOT_ASSESSED y negocio NOT_AUTHORIZED. No expone payload
  clínico, claves/URLs, IDs de cabecera, hashes o tokens. CAPTURE_SEALED no significa
  copia final, ACCEPTED o dueño cambiado. No llama start, copyBatch o release.
- Fallo de admisión/cierre no invoca callback; una escritura pudo confirmarse y no
  se revierte por inferencia. Tras callback, observe vuelve a verificar vínculo,
  claim/período/control; una invalidación posterior impide reportar éxito. Errores
  técnicos saneados, principal conservado si cerrar sesión también falla. Ante fallo
  se conserva PROCESSING/reserva; reobservar no concede permiso de reenvío remoto.
- La admisión NO es lease exclusivo ni prueba exactamente una ejecución entre
  procesos. Dos llamadas pueden trabajar la MISMA página; hashes/idempotencia/CAS
  existentes impiden sobrescritura/regresión, y la expectativa impide empezar una
  página posterior con selector viejo. Inspecciones S3 pueden repetirse/terminar
  tras invalidación; los mutadores revalidan su fence, sin prometer cancelación remota.
  Futuras decisiones terminales deben competir también con el control original.
- Módulo explícito fuera del grafo actual, sin SDK/bootstrap/controller/worker.
  Exige proveedor captureBatch compatible inyectado, clona schemas sin autoCreate/
  autoIndex. No altera la llamada anterior captureBatch(archiveId): el argumento
  adicional es interno/opcional y no levanta guardas de capturas previas/V1.

Validación: **45 nuevas** (42 del enlace/admisión con dobles + tres de captura
con expectativa). Cubren cuatro escrituras con rollback, no-op/exhaustión, permisos/
claims/época/cursor incoherentes, repetición sin avanzar otra página, respuesta/cierre
inciertos, consulta sin fence, invalidación tras callback, privacidad HTTP y módulo
fuera del grafo. Focalizadas **3/94, 12.008 s**; revisión final de observe **1/42,
7.799 s**. Regresión seleccionada **133 suites/2581 pruebas aprobadas, 63.607 s**.
Build/check de todos los arneses/ESLint de once TS correctos. No prueba transacciones,
concurrencia o S3 reales del nuevo método; 45 Mongo del 68 son evidencia anterior.
Ocho suites globales heredadas siguen como deuda separada.

Compatibilidad: HTTP/DTO/éxitos y PUT animal intactos; captureStepRevision privado
incluso en respuestas PROCESSING. Sin aceptación pública, cambios de dueño/períodos,
copias, migraciones o nuevas reglas médicas/IA/OTP. Impacto centralizado en la guía
frontend; no nuevos MD. Sin Mongo/S3/AWS/Docker, commit/push o despliegue en este bloque.
Prettier/git diff --check correctos; 210 enlaces locales de cuatro documentos
afectados revisados, cero rotos.

Siguiente: ampliar arnés opt-in para el enlace completo con fences/cursor/errores
concurrentes reales y ejecutar solo con autorización específica de entorno nuevo.
Conservar retención/corte estable/commit/histórico/recuperación como pendientes;
no habilitar copias o aceptación a partir de progreso CAPTURE_SEALED.

### Subbloque 70: arnés del avance por ítem preparado, sin ejecución Mongo

Estado al cerrar el 70; ensayo posterior completado en el 71, abajo.

2026-11-01 America/Bogota. Base limpia `1b8671f`, rama esperada y origin local
coincidentes. Solo pruebas y dos documentos existentes; sin cambios de runtime,
dependencias, HTTP, reglas de negocio o ajustes frontend.

La [suite existente](../test/animal-transfer/integration/transfer-acceptance.mongo.integration.ts)
prepara **18 casos adicionales, 63 totales** (45 anteriores + 18), con dos clientes
y servicios/repositorios reales de admisión, captura y checkpoint:

- Cuatro pasos hasta CAPTURE_SEALED, expectativas de revisión y fences de solicitud/
  ítem/claim/control en una tx reconocida antes de insertar entradas en otra.
  Conserva PROCESSING, dueño/períodos/eventos/avisos y reservas originales, sin copias
  o permiso de negocio. Otro ítem reservado y el rechazado permanecen intactos.
- Rollback de cuatro escrituras sin callback, claim/época/período incoherentes y
  respuesta de aplicación perdida DESPUÉS de commit reconocido. Observe no escribe
  permisos; no se simula red/failover/UnknownTransactionCommitResult o cierre remoto.
- Error después de checkpoint no inicia la página siguiente; error antes permite
  replay de entrada inmutable sin duplicarla. Dos callbacks pueden repetir la misma
  página y terminar con una entrada/incremento: no lease/exactamente una ejecución.
  Barrera previa a checkpoint fuera de su tx, sin sostener lock contra otro cliente.
- Snapshot antiguo de admisión compite por CAS; observe puede devolver estado viejo,
  sin fence. Invalidación sintética antes/después del callback deniega sin liberar
  o adoptar reserva; no recuperación soportada. Progreso privado y retry sin avances.

Mismo opt-in/URI, parser loopback, namespace por caso, allowlist de **19** colecciones,
monitor/drenaje/limpieza. Barreras demoran/fallan alrededor de operaciones reales,
sin fabricar resultados. Captura sin archivos e I/O de almacenamiento prohibido.
**Los 63 casos están compilados, no ejecutados contra Mongo en este bloque.**

Validación sin conexión: compilación de todos los arneses, ESLint de cuatro TS y
**3 suites/108 pruebas, 16.323 s** (guardas + enlace con dobles + captura); AST cuenta
63 sin evaluar hooks. Primer intento bloqueado por EPERM de caché Jest en sandbox;
repetición autorizada fuera aprobada. Sin cambios de runtime, no se repite build/
regresión amplia del 69. Los 45/45 del 68 siguen siendo evidencia anterior. Sin
nuevas colecciones/índices, migraciones, activación, infraestructura, commit o push.
Guía frontend/mapa sin cambios por ausencia de impacto; ningún MD nuevo.

Ensayo **PENDIENTE de autorización específica**: inspeccionar Docker Desktop local/
iniciarlo en segundo plano si está cerrado y verificar `desktop-linux`/endpoint local.
Contenedor nuevo `animalrecord-item-capture-mongo-test-1b8671f`, Mongo **8.0.34** de
caché por `mongo@sha256:4a4ab5d4834207389e0d7270fac988e21ffedccecba77991a552f755df229907`,
sin descargas; replica set de un miembro `animalrecord_acceptance_test`,
**127.0.0.1:27018**, tmpfs /data/db 1024 MiB y /data/configdb 64 MiB, WiredTiger 0.25 GiB.
Ejecutar 63 casos, incluido DDL negativo previo e invalidaciones sintéticas de
controles/claims/períodos SOLO en namespaces propios; verificar su ausencia y retirar
exclusivamente ese contenedor. Detenerse si cambia contexto/endpoint, falta imagen
o puerto/nombre están ocupados. Excluye Atlas, Mongo existente 27017, servicios
externos reales, migraciones/despliegues y otros ensayos (47 flow/120 medios).
Disponibilidad actual de imagen/puerto no comprobada. Autorización del 68 cerrada.

Siguiente: autorizar/ejecutar ese alcance, registrar evidencia y cerrar el entorno;
después enlazar preparación/corte estable. Aceptación pública, retención, commit,
históricos y recuperación operativa siguen pendientes.

### Subbloque 71: ensayo Mongo del avance por ítem completado

2026-11-01 America/Bogota, misma base `1b8671f`; seis archivos del 70 sin commit
conservados. Autorización expresa del entorno/63 casos propuestos, utilizada y
cerrada. Docker Desktop iniciado en segundo plano; contexto `desktop-linux`/pipe
local, imagen exacta en caché, sin descargas. Contenedor
`animalrecord-item-capture-mongo-test-1b8671f`, replica set de un miembro, Mongo
**8.0.34**, puerto **127.0.0.1:27018**, tmpfs y WiredTiger según propuesta.

**63/63 aprobados en primera pasada, 33.620 s**, sin fallos ni correcciones de
código/pruebas. Incluye los 18 nuevos del enlace: fences en la misma tx reconocida
antes de captura, rollback, entrada persistida antes de checkpoint, dos callbacks
reproduciendo una página sin duplicar/avanzar dos veces, snapshot antiguo sin
permiso, pérdida de respuesta de aplicación tras commit e invalidación sintética.
No lease exclusivo, cancelación remota o recuperación inferida; estado permanece
PROCESSING y propiedad/períodos sin cambios. I/O de almacenamiento prohibido,
recibos de medios sintéticos, sin archivos/S3/servicios reales.

[Evidencia de versiones/topología/casos/hashes y cada namespace](./validation/transfer-item-capture-mongo-71.json).
**63 namespaces** creados y verificados ausentes; solo admin/config/local antes de
retirar el contenedor. Identidad/nombre/imagen/label comprobados antes de eliminar
exclusivamente ese contenedor; ausencia del contenedor y 27018 sin listeners a las
**11:54:36 -05:00**. Sin Atlas, Mongo existente 27017, otros ensayos, migraciones,
despliegue, commit o push. No se repite build/regresión del 70/69 sin cambios de
runtime; los 63 resultados Mongo son independientes de las 108 pruebas sin conexión.
Ocho suites globales heredadas siguen como deuda. Ningún MD nuevo; sin impacto
frontend/dependencias que requiera modificar sus guías.

Siguiente: cerrar requisitos/contrato del enlace CAPTURE_SEALED → preparación por
ítem con la reserva original. No activar copias/aceptación a partir de progreso;
corte estable, retención, commit e histórico/recuperación siguen pendientes.
Cualquier ensayo nuevo de infraestructura requiere autorización específica.

### Subbloque 75: arnés de persistencia histórica preparado, sin Mongo

Se amplía el arnés de aceptación existente, conservando opt-in/URI/allowlist y
limpieza por marcador/namespace. Sin cambios de runtime, SDK, colecciones o índices.
El helper primero usa el inicio real del 66 para decisión/reserva y después siembra
una ficha/archivo/manifiesto sellado coherentes con pins S3 sintéticos. NO ejecuta
captura con archivos ni certifica bytes, sellado remoto o conservación.

Los 22 escenarios adicionales cubren:

- Una tx con los cinco fences/intención y recibo mínimo; replay entre clientes.
- Rollback en cada escritura; conflictos de bucket/digest/hash de archivo/sello.
- Snapshot concurrente con replay idéntico o conflicto de digest; respuesta de
  aplicación perdida DESPUÉS de commit Mongo reconocido, no fallo de red/servidor.
- Invalidación adversarial de epoch/claim; ambas órdenes de carrera entre
  preparación y claimant base, sin usar vencimiento para probar cierre remoto.
- Exclusión de intentos corruptos/null y falta de cada unicidad de archivos.

Las barreras históricas operan antes de consultas/escrituras reales; se consumen
una vez para permitir retries del driver. En las carreras se pausa antes de tomar
el lock de escritura compartido, evitando que la propia prueba bloquee al segundo
cliente. No sustituye resultados de query/commit. El AST cuenta los casos sin
evaluar beforeEach/globalSetup; las guardas nuevas no abren conexiones.
Resultados sin conexión en el checkpoint; **ninguno de los 85 se ejecutó en el 75**.

**Propuesta original del 75, ejecutada/cerrada en el 76:** contenedor nuevo y dedicado
`animalrecord-historical-intent-mongo-test-1319780`, imagen local `mongo:8.0.34`
sin descargas, bind exclusivo `127.0.0.1:27018`, replica set de un miembro
`animalrecord_acceptance_test`, dos clientes. Docker debe estar disponible; no se
inicia infraestructura por inferencia. Solo el arnés `test:integration:transfer-acceptance`
con sus 85 casos y namespaces aleatorios `animalrecord_acceptance_test_*`.
Incluye DDL/seed e invalidaciones sintéticas de la allowlist existente y pruebas
negativas de índices (también id y archiveId/sourceKey del manifiesto), sin S3/AWS,
copyBatch, Atlas, Mongo existente 27017, migraciones, despliegue o casos de medios.
Al terminar: verificar cada namespace ausente, retirar solo el contenedor cuya
identidad se compruebe y confirmar 27018 libre; registrar evidencia de resultados,
versión/topología y limpieza. El 76 recibió autorización nueva, separada del 71.

### Subbloque 76: ensayo Mongo de intención histórica completado

2026-11-02 America/Bogota. Se ejecutó exclusivamente el arnés de aceptación
ampliado en el 75 con autorización expresa. Resultado y limpieza en el checkpoint
y [JSON de evidencia](./validation/transfer-historical-intent-mongo-76.json), con
casos, duración, 85 namespaces y hashes de 12 fuentes sin cambios durante la corrida.

Los 22 casos nuevos comprobaron en Mongo los cinco fences/intención en una tx,
rollback, replay y conflictos de definición, snapshots concurrentes, pérdida de
respuesta de aplicación después de commit reconocido, invalidaciones y ambas
carreras con el claimant base. Se conserva su límite: ficha/archivo/manifiesto y
revisiones/digests son sintéticos, no captura con archivos ni bytes S3 verificados.

Docker no estaba operativo: su primer arranque falló en el socket local de
dockerInference y el reinicio normal autorizado restauró el motor. La etiqueta
mongo:8.0.34 no existía; se usó el digest ya cacheado bajo mongo:8.0 después de
verificar MONGO_VERSION=8.0.34 y buildInfo. No hubo descargas, reset o borrado de
datos Docker preexistentes. Contenedor, labels, imagen y puerto se verificaron antes de crear
el replica set y antes de retirar exclusivamente ese contenedor. No se ejecutaron
otros arneses, S3/AWS, copyBatch, migraciones, despliegue, commit o push.

Sin correcciones de código/pruebas; no se repite build/regresión del 74/75.
NOT_AUTHORIZED/NOT_ASSESSED, guarda inicial y reglas V1 intactas. Ninguna
observación/ausencia de lease demuestra fin remoto, retención o permiso de negocio.
La autorización del entorno queda utilizada y cerrada; un ensayo posterior requiere
otra autorización específica. Siguiente contrato concreto en el checkpoint.

### Subbloque 79: arnés de observación/staging preparado, sin Mongo

2026-11-02, base `13bb5ec`. Se amplía el mismo arnés y sus barreras/guardas:
**30 casos nuevos, 115 totales**. No cambian runtime, colecciones/allowlist,
bootstrap/opt-in, índices o contrato HTTP. La semilla parte del inicio real del 66
y manifiesto sintético del 75; el lector doble solo usa streams en memoria, sin
SDK ni almacenamiento. No certifica captura con archivos, procedencia o retención.

Casos añadidos: lectura/probe sin fences; pareja y cuatro fences en una tx;
replay entre clientes sin nueva lectura; cinco rollbacks; confirmaciones concurrentes
idénticas o de revisión distinta; invalidación de epoch/claim/solicitud/sello tras
leer bytes; respuesta perdida tras commit reconocido y error de aplicación después
de cerrar sesión; fallo de lectura/digest/revisión; parejas parciales/corruptas,
huérfanos excluidos del claimant, unicidades ausentes y observaciones incoherentes.
Las barreras Mongo preceden las operaciones reales y se consumen una vez para
permitir retries; las de bytes solo rodean el lector sintético. El caso principal
comprueba sesiones cerradas durante la lectura, una sola actualización de archivo
y metadatos de snapshot/tx/commit majority, sin sustituir resultados del driver.
Validación sin conexión en el checkpoint; **los 115 aún no se ejecutaron aquí**.

**Propuesta original del 79, ejecutada/cerrada en el 80:** contenedor dedicado nuevo
`animalrecord-staging-intent-mongo-test-13bb5ec`, Mongo **8.0.34** desde caché por
digest comprobado, sin descargas; bind exclusivo `127.0.0.1:27018`, replica set de
un miembro `animalrecord_acceptance_test`, dos clientes y namespaces aleatorios
`animalrecord_acceptance_test_*`. Comprobar Docker/imagen/puerto e identidad antes
de crear; no iniciar/reiniciar servicios sin autorización expresa del entorno.
Solo `test:integration:transfer-acceptance` (115 casos), DDL/seed e invalidaciones
sintéticas de su allowlist de 19 colecciones, incluidos negativos de índices.
Sin S3/AWS, copyBatch, otros arneses, Atlas, Mongo existente 27017, migraciones o
despliegue. Al terminar, verificar los 115 namespaces ausentes, retirar solo ese
contenedor identificado y comprobar 27018 libre; registrar versiones/topología,
casos/resultados, hashes y limpieza. La autorización del 76 sigue cerrada.

### Subbloque 80: ensayo Mongo de observación/staging completado

2026-11-02 America/Bogota, base `bf2c82c`. Tras autorización expresa nueva se
ejecutó exclusivamente el arnés ampliado del 79: **115/115 en primera pasada,
71.699 s**, npm exit 0. Resultado por caso, 115 namespaces y hashes de 17 fuentes
sin cambios en [evidencia JSON](./validation/transfer-staging-intent-mongo-80.json).
Sin correcciones de runtime/arnés, cambios HTTP o repetición de regresión amplia.

Los 30 casos nuevos ensayaron en Mongo lectura/probe, pareja/fences atómicos,
rollback, replay entre clientes sin nueva lectura, confirmaciones concurrentes,
invalidación, errores de aplicación tras commit/cierre, corrupción y negativos
de unicidades/claimant. La lectura de bytes es un doble de streams en memoria;
no demuestra procedencia, conservación, captura con archivos o acceso S3 real.
Respuesta perdida significa observación de aplicación posterior a commit Mongo
reconocido, no fallo de red/servidor. NOT_AUTHORIZED/NOT_ASSESSED se conservan.

Motor Docker ya activo; imagen Mongo 8.0.34 de caché por digest comprobado sin
descargas ni reinicios. Un miembro/dos clientes, bind local 27018 y tmpfs;
115 namespaces ausentes y solo admin/config/local antes de retirar el contenedor
identificado. Puerto libre a las **16:26:53 -05:00**. Sin cambios en contenedores
preexistentes, otros arneses, S3/AWS, copyBatch, migración, despliegue o commit/push.
**Autorización utilizada y cerrada**; otro ensayo requiere autorización específica.
Siguiente contrato local en el checkpoint; cobertura/corte remoto/retención pendientes.

### Subbloque 84: arnés del recorrido/digest preparado, sin Mongo

2026-11-02, base `140fcc2`. El mismo arnés de aceptación añade **33 casos, 148
totales**; sin cambios de src, opt-in/globalSetup, 19 colecciones de allowlist,
índices o contratos HTTP. La semilla usa inicio/reserva reales y filas/manifiesto
sellados sintéticos, no captura con archivos o bytes S3. Observador/preparador
reales de 81–83; almacenamiento/SDK/copyBatch siguen prohibidos.

Casos: >100 entradas/archivos; payload sintético grande diseñado para producir
firstBatch corto sin getMore; páginas vacías y cero archivos; digest y cuatro
fences en una tx; replay entre clientes sin filas nuevas; cinco rollbacks;
invalidación durante snapshots de lectura, al terminar archivos y antes de
confirmar; confirmaciones concurrentes iguales/distintas; respuesta de aplicación
perdida tras commit reconocido y error después de cierre real; corrupción, ausencia
de cada índice de entradas requerido, conteos incompletos y prueba JSON rechazada.
No modelan pérdida de respuesta del servidor, fin remoto, retención o propiedad.

Cinco barreras nuevas preceden queries/escrituras o rodean devoluciones reales;
no sustituyen resultados y se consumen una vez para permitir retries del driver.
La evidencia de commandStarted retiene solo colección/limit/singleBatch/orden/
collation/marca transaccional, nunca filtros/payloads/comandos completos; contempla
sort como Map del driver instalado. El AST cuenta sin ejecutar hooks; seis guardas
nuevas se prueban sin conexión. Resultados en el checkpoint. **Los 148 no se han
ejecutado en el 84**; no se genera evidencia JSON de una corrida no realizada.

**Propuesta original, NO autorizada; sustituida por el alcance del 87:** contenedor dedicado nuevo
`animalrecord-manifest-digest-mongo-test-140fcc2`, imagen local Mongo **8.0.34**
de caché por digest a comprobar, sin descargas; bind exclusivo `127.0.0.1:27018`,
replica set de un miembro `animalrecord_acceptance_test`, dos clientes y namespaces
aleatorios `animalrecord_acceptance_test_*`. Comprobar Docker/imagen/puerto e
identidad antes de crear; iniciar Docker solo si el entorno se autoriza expresamente.
Solo `test:integration:transfer-acceptance` (148 casos), DDL/seed e invalidaciones
sintéticas de su allowlist, incluidos negativos de índices. Sin Atlas/Mongo
existente 27017, S3/AWS, copyBatch, otros arneses (incluidos los 120 de medios),
migraciones o despliegue. Verificar los 148 namespaces ausentes, retirar solo el
contenedor identificado y confirmar 27018 libre; registrar versiones/topología,
casos, hashes y limpieza. La autorización del 80 sigue utilizada y cerrada.

### Subbloque 87: arnés de observación de origen preparado, sin Mongo

2026-11-04, base `be432d2`. El mismo arnés de aceptación añade **39 casos, 187
totales**, sin cambios de src, opt-in/globalSetup, 19 colecciones de allowlist o
índices. Reutiliza inicio/reserva originales y manifiesto/streams sintéticos;
la semilla fija desde su creación la revisión con/sin VersionId, sin refijar
archivos/intenciones ya preparados. Observador y preparador reales del 85–86,
sin SDK/S3, captura con archivos o copyBatch.

Casos: consulta vacía sin fences, persistencia con cuatro fences y CAS en una tx,
replay entre clientes sin I/O, cinco rollbacks, retry de snapshot como replay y
callbacks que repiten la lectura; invalidación durante I/O y antes del fence de
control; respuesta de aplicación perdida tras commit reconocido y error después
del cierre real. Negativos de SHA/revisión inicial/final, corrupción y JSON
incoherente, intención ausente, unicidades, claimant huérfano y convivencia en
ambos órdenes con histórico/staging. Cambio posterior al HEAD final mantiene
NOT_ASSESSED/NOT_AUTHORIZED: no demuestra retención ni cierre remoto.

El lector sintético existente añade modo SOURCE y snapshots de targets/pins;
tres barreras de un uso cubren lectura, respuesta final observada y escritura
de evidencia, sin sustituir queries/commit. Se reutiliza HISTORICAL_SNAPSHOT
para la lectura compartida del archivo. AST/guardas sin conexión en el checkpoint.
**Los 187 no se ejecutaron en el 87**; el 88 registra su ejecución y evidencia.

**Entorno propuesto en el 87, autorizado y cerrado en el 88:** contenedor dedicado nuevo
`animalrecord-source-observation-mongo-test-be432d2`, imagen local Mongo **8.0.34**
de caché por digest a comprobar, sin descargas; bind exclusivo `127.0.0.1:27018`,
replica set de un miembro `animalrecord_acceptance_test`, dos clientes y namespaces
aleatorios `animalrecord_acceptance_test_*`. Comprobar Docker/imagen/puerto e
identidad antes de crear; iniciar Docker solo si se autoriza expresamente.
Solo `test:integration:transfer-acceptance` (187 casos), DDL/seed e invalidaciones
sintéticas de su allowlist, incluidos negativos de índices. Sin Atlas/Mongo
existente 27017, S3/AWS, copyBatch, otros arneses (incluidos los 120 de medios),
migraciones o despliegue. Verificar los 187 namespaces ausentes, retirar solo el
contenedor identificado y confirmar 27018 libre; registrar versiones/topología,
casos, hashes y limpieza. La autorización del 80 sigue utilizada y cerrada.

### Subbloque 88: ensayo Mongo de origen y manifiesto completado

2026-11-04, base `3041d51`, árbol limpio. Autorización expresa recibida para solo
los 187 casos del arnés de aceptación, Mongo/Docker local dedicado y limpieza;
sin descargas, Mongo existente, S3/AWS, otros arneses, migración o despliegue.

**187/187 en primera pasada, 91.924 s**, incluidos 39 del 87 y 33 del 84, sin
corregir runtime/arnés. Observador/preparador originales del 81–86, manifiesto y
streams sintéticos; la preparación con/sin VersionId se define en la semilla,
sin refijar intenciones. Concurrencia/retry, rollback, invalidación y fallos de
aplicación tras commit/cierre comprobados en Mongo real. Una respuesta perdida
de aplicación sigue a un commit reconocido, no simula fallo de red/servidor.
No prueba captura con archivos, cobertura remota, retención, corte o copia física;
OBSERVED_ONLY/NOT_ASSESSED/NOT_AUTHORIZED y aceptación deshabilitada se conservan.

Docker ya activo; imagen 8.0.34 de caché por digest comprobado, sin descargas o
reinicios. Un miembro/dos clientes, bind local 27018 y tmpfs; 187 namespaces
verificados ausentes y solo admin/config/local antes de retirar el contenedor
identificado. Puerto libre a las **13:37:29 -05:00**; ningún contenedor preexistente
modificado. 21 hashes de fuentes idénticos antes/después de la corrida.
[Versiones, topología, casos, namespaces y hashes](./validation/transfer-source-observation-mongo-88.json).
**Autorización utilizada y cerrada.** Sin commit/push; validación local amplia
del 86 separada, ocho suites globales heredadas todavía pendientes. Siguiente
contrato concreto en el checkpoint; efectos/corte/retención/consumo de negocio pendientes.

### Subbloque 90: arnés de bytes de staging preparado, sin Mongo

2026-11-04, base `6ce1e7c`. El mismo arnés de aceptación añade **46 casos, 233
totales**, sin cambios de src, opt-in/globalSetup, 19 colecciones de allowlist o
índices. Reutiliza inicio/reserva originales y semilla de pareja histórica/staging;
el lector sintético existente añade modo STAGING con revisión independiente, con/
sin VersionId. El preparador enruta cada lectura al colector correspondiente.
Sin SDK, captura con archivos, copyBatch o copias físicas.

Casos: lectura/consulta sin fences, observación/CAS/cuatro fences en una tx,
replay entre clientes sin I/O, cinco rollbacks, confirmaciones concurrentes iguales
y distintas, callbacks que repiten lectura, invalidación durante I/O y antes del
fence de control; respuesta de aplicación perdida tras commit reconocido y error
tras cierre real. Predecesores incompletos/corruptos, observación corrupta/huérfana,
JSON incoherente/MATCH, unicidades y quinto campo excluido del claimant.
Convivencia origen/histórico/staging en ambos órdenes, digest local recalculado
sin cambios por esa metadata y cambio posterior a HEAD sin inferir retención.

Tres barreras de un uso cubren lectura, respuesta final observada y escritura de
evidencia. La query compartida sigue usando HISTORICAL_SNAPSHOT; no se sustituyen
resultados/commit. Seis guardas nuevas comprueban esos puntos, pins/targets y HEAD
capturado con streams sin conexión. AST/validación en el checkpoint. **Los 233 no
se ejecutaron en el 90**; el 91 registra su ejecución y evidencia.

**Entorno propuesto en el 90, autorizado y cerrado en el 91:** contenedor dedicado nuevo
`animalrecord-staging-bytes-mongo-test-6ce1e7c`, imagen local Mongo **8.0.34** de
caché por digest a comprobar, sin descargas; bind exclusivo `127.0.0.1:27018`,
replica set de un miembro `animalrecord_acceptance_test`, dos clientes y namespaces
aleatorios `animalrecord_acceptance_test_*`. Tmpfs /data/db 1024 MiB y /data/configdb
64 MiB, WiredTiger 0.25 GiB. Comprobar Docker/imagen/puerto e identidad antes de
crear; iniciar Docker solo si se autoriza expresamente. Solo
`test:integration:transfer-acceptance` (233 casos), DDL/seed e invalidaciones de su
allowlist, incluidos negativos de índices. Sin Atlas/Mongo existente 27017,
S3/AWS, copyBatch, otros arneses (incluidos los 120 de medios), migraciones o
despliegue. Verificar los 233 namespaces ausentes, retirar solo el contenedor
identificado y confirmar 27018 libre; registrar versiones/topología/casos/hashes
y limpieza. La autorización del 88 sigue utilizada y cerrada.

### Subbloque 91: ensayo Mongo de bytes de staging completado

2026-11-04, base `6ce1e7c`, con los seis archivos del 90 SIN COMMIT conservados
(cuatro TS/dos documentos). Autorización expresa para solo los 233 casos del arnés,
Mongo/Docker dedicado y limpieza, sin descargas, Mongo existente, S3/AWS, otros
arneses, migración o despliegue. Índice vacío; no se hizo commit/push.

**233/233 en primera pasada, 119.087 s**, incluidos 46 nuevos del 90, sin fixes
adicionales de runtime/arnés. Confirma CAS/fences, rollback, concurrencia de
revisiones iguales/distintas, lecturas duplicadas, invalidación, predecesores,
replay sin nuevo I/O y errores de aplicación posteriores al commit/cierre reales.
Convivencia origen/histórico/staging y digest local sin alterar por esa metadata.
La respuesta perdida es de aplicación tras commit reconocido, no pérdida del
servidor/red. Manifiesto/bytes sintéticos: no demuestra captura con archivos,
procedencia remota completa, retención, corte estable, copia o cambio de dueño.
OBSERVED_ONLY/NOT_ASSESSED/NOT_AUTHORIZED y aceptación deshabilitada se conservan.

Mongo 8.0.34, un miembro/dos clientes. Docker ya activo e imagen de caché por
digest verificada, sin descargas/reinicios. Bind local 27018/tmpfs, 233 namespaces
verificados ausentes y solo admin/config/local antes de retirar el contenedor
identificado; 27018 libre a las **14:18:12 -05:00**. Ningún contenedor preexistente
modificado. 22 hashes de fuentes idénticos antes/después del ensayo.
[Versiones, topología, casos, namespaces y hashes](./validation/transfer-staging-bytes-mongo-91.json).
**Autorización utilizada y cerrada.** Pruebas locales del 90 separadas; ocho suites
globales heredadas pendientes. Siguiente contrato concreto en el checkpoint;
efectos/cobertura/corte/retención/consumo de negocio pendientes.

### Contexto persistente y siguiente paso

- [x] Mapa de módulos, invariantes y riesgos en
      [application-map.md](./application-map.md).
- [x] AGENTS.md indica leer mapa/plan/estrategia y registrar avances al retomar.
- [x] Preflight médico y captura paginada/reanudable del periodo inicial:
      cuarto subbloque. Aún no habilita aceptación.
- [x] Aislar PUT de emisiones nuevas y reconciliar promoción incierta: quinto
      subbloque. No cubre automáticamente medios legacy ni todos los escritores.
- [x] Migración interna explícita de foto/adjuntos legacy: sexto subbloque;
      contrato registrado y pruebas simuladas, sin ejecución real/autorización de rollout.
- [x] Recuperación inicial de migración por detención técnica e inventario de
      claims/reservas sin inferir huérfanos: séptimo subbloque, sin ejecución real.
- [x] Journal/identidad persistida de operaciones e instancias para nuevos claims:
      octavo subbloque. Incertidumbre explícita y compatibilidad legacy, sin retirar tokens.
- [x] Adquisición transaccional y recuperación explícita/auditada previa al permiso
      con fence contra adquisiciones tardías: noveno subbloque, pruebas simuladas.
- [x] Arnés opt-in preparado con guardas/compilación sin conexión: décimo subbloque.
- [x] Primera ejecución real del arnés, once pruebas aprobadas y limpieza local:
      undécimo subbloque; evidencia limitada al replica set de un nodo.
- [x] Importador explícito interno de antecedentes/procedencia/referencias y
      pruebas sintéticas A→B→C/devolución: duodécimo subbloque. No integración
      automática con captura posterior ni transferencia completa.
- [x] Plan persistido/paginado de referencias históricas y destinatarias:
      decimotercer subbloque. PLANNED no es activación ni cierre de períodos.
- [x] Materialización explícita/reanudable desde staging, sin sobrescritura y
      con reconciliación de identidad/digest: decimocuarto subbloque. Colisiones
      ajenas se detienen, no se declaran resueltas ni se activa ninguna referencia.
- [x] Generaciones explícitas para materialización no iniciada y guardas contra
      activación legacy: decimoquinto subbloque. V1 emitido sigue inmutable;
      colisión en una generación tampoco autoriza sobrescritura ni cambio de ruta.
- [x] Registro interno explícito/inmutable por archivo con procedencia PREPARED,
      separado de tickets y publicación: decimosexto subbloque. No concede acceso
      ni activa referencias; guardas ordinarias siguen sin excepciones.
- [x] Recorrido paginado de metadatos del conjunto con digests/fence ligado al
      control: decimoséptimo subbloque. METADATA_OBSERVED no es verificación S3,
      epoch universal de escritores, actualidad del expediente activo o permiso.
- [x] Observación paginada S3 de solo lectura ligada a la corrida y sus registros,
      con HEAD/GET/HEAD, digest y checkpoint bajo fence: decimoctavo subbloque.
      No materializa/repara/adopta, activa o autoriza; solo evidencia observada.
- [x] Identidad monotónica en los cinco mutadores de reserva e invalidación de
      recorridos Mongo/S3 frente a ABA: decimonoveno subbloque. No epoch universal
      de contenido, fin remoto o autorización de commit.
- [x] Vínculo inmutable de NUEVAS cabeceras con reserva original, creación y
      todos sus mutadores/checkpoints cercados transaccionalmente; cabeceras
      previas no adoptadas: vigésimo subbloque. Sin consumo/publicación.
- [x] Colaborador de consumo único de observaciones dentro de transacción del
      llamador, con marcadores cabecera/corrida y pins de preparación/planes:
      vigesimoprimer subbloque. No llamador de negocio/publicación/propiedad.
- [x] Arnés OPT-IN del consumo con escritura conjunta sintética, rollback, dos
      clientes/carreras y cambios de reserva/fences, más respuesta ocultada tras
      commit: subbloque 22 preparado/compilado y guardas verificadas sin conexión.
      Quince casos Mongo pendientes de ejecución, no aceptación habilitada.
- [x] Primera ejecución real autorizada del arnés de evidencia: subbloque 23,
      quince casos aprobados en un nodo, con arreglo de persistencia de objetos
      vacíos del snapshot y limpieza comprobada de treinta bases/contenedor.
- [x] Proyección pura de referencias destinatarias: subbloque 24, conjunto completo
      validado, destinos generacionales y candidatos separados de originales;
      sin I/O, activación o permiso de traspaso.
- [x] Lectura coherente del conjunto para proyección bajo sesión del llamador,
      reserva/período/fences/digests: subbloque 25, con pruebas de deriva/consumo
      simuladas; una lectura snapshot NO adquiere fence o permiso de commit.
- [x] Arnés OPT-IN del lector + consumo preparado: subbloque 26, veinte escenarios,
      comando/opt-in propios, guardas/compilación/descubrimiento sin conexión.
- [x] Primera ejecución real del lector + consumo: subbloque 27, veinte casos
      aprobados en un nodo sin arreglos de código/tests; limpieza de veinte
      bases y contenedor comprobada. Sin S3 real o negocio aplicado.
- [x] Auditoría de escritores/efectos remotos y contrato técnico propuesto de
      corte estable S3: subbloque 28, solo documentación. No demuestra fin remoto.
- [x] Lector interno paginado de journals por animal, incluidos terminales sin
      tokens: subbloque 29. Cobertura incompleta y efectos no evaluados explícitos;
      sin recuperación/cierre S3. Índice recomendado documentado, no creado.
- [x] Contrato y modelo puro de intención/autorización por efecto de promoción
      foto/diario: subbloque 30, revisión/CAS, retries modelados y respuesta perdida;
      sin persistencia/dispatch ni cierre remoto. Contrato durable sigue propuesto.
- [x] Persistencia interna separada y transaccional de puerta/efectos/intentos/
      evidencia con CAS/fences, hidratación y tombstone: subbloque 31. Módulo
      opt-in sin dispatch; índices declarados, solo pruebas simuladas.
- [x] Arnés Mongo OPT-IN dedicado a promoción: subbloque 32, 26 escenarios
      preparados; guardas/compilación/descubrimiento sin conexión aprobados.
- [x] Revisión y procedimiento concreto del ensayo posterior preparados sobre
      `9ca8456`; autorización y ejecución reales pendientes. Ver
      [animal-media-promotion-mongo-runbook.md](./animal-media-promotion-mongo-runbook.md).
- [x] Validación real autorizada de promociones: subbloque 33, 26/26 aprobadas;
      expectativa del test corregida tras primera pasada 25/26. 52 bases de dos
      intentos y contenedor eliminados. Ver animal-media-promotion-mongo-validation.md.
- [x] Enlace de identidad coordinador→callers foto/diario→confirmación: subbloque
      34, opt-in desde create y contexto congelado, sin permiso de envío/dispatch.
- [x] Ensayos SDK de transporte sin red: subbloque 35, 28 casos nuevos y regresión
      94/1451; límites de maxAttempts/metadata/handlers y revocación comprobados.
- [x] Dispatcher interno por efecto: subbloque 36, una invocación/handler propio,
      permiso nuevo por delegación, UNKNOWN y errores locales terminales; 39 casos
      nuevos y regresión 95/1490. Aislado de callers y sin infraestructura real.
- [x] Fence del ticket ante sellado: subbloque 37, CAS en los tres pasos junto
      con journal/control/puerta, 39 casos nuevos + cuatro del dispatcher y
      regresión 96/1533. Arnés Mongo ampliado a 28 casos compilados, no ejecutados.
- [x] Arnés Mongo + dispatcher/transporte falso preparado: subbloque 38, comando/
      opt-in/namespace propios, 21 casos compilados sin ejecución Mongo; 57 guardas
      nuevas sin conexión y regresión 97/1590 aprobada. Los 28 casos anteriores
      conservados. Entorno concreto propuesto pendiente de autorización específica.
- [x] Validación real autorizada de ambos arneses: subbloque 39, 28/28 y 21/21
      aprobados en primera pasada, 49 bases verificadas ausentes y contenedor
      retirado. Sin cambios de código/tests; Mongo de un nodo y transporte S3 falso.
- [x] Verificación/sellado aislados por efecto: subbloque 40, HEAD/GET/HEAD y
      MATCH+sello transaccionales cercados. 85 pruebas nuevas y regresión 99/1675,
      sin infraestructura real/callers. Error interno y mapeo HTTP solo propuesto.
- [x] Arnés opt-in del sellado preparado: subbloque 41, 23 casos compilados sin
      ejecución Mongo, namespace/opt-in/transporte HEAD/GET propios. 50 guardas
      sin conexión y regresión 100/1725 aprobadas; entorno propuesto pendiente.
- [x] Validación local autorizada del sellado: subbloque 42, 23+28+21 casos
      aprobados en primera pasada, 72 namespaces ausentes y contenedor retirado.
- [x] Ciclo interno de confirmación aislado: subbloque 43, 37 casos nuevos y
      regresión 101/1762; no callers, infraestructura real o cambios HTTP.
- [x] Factoría AWS/configuración explícita y mapeo HTTP: subbloque 44, 35 casos
      nuevos y regresión 102/1797, sin conexión de callers o infraestructura real.
- [x] Arnés Mongo opt-in del ciclo completo preparado: subbloque 45, 22 casos
      compilados sin ejecución Mongo, 52 guardas y regresión 103/1849 aprobadas.
- [x] Validación local autorizada del ciclo completo/regresión: subbloque 46,
      94/94 aprobados en primera pasada, 94 namespaces ausentes y contenedor retirado.
- [x] Requisitos Mongo/inspector de solo lectura: subbloque 47, 44 pruebas nuevas
      y regresión 104/1893; ocho escenarios Mongo preparados, sin ejecución real.
- [x] Validación local autorizada del inspector/regresión: subbloque 48, 102/102
      en primera pasada, 102 namespaces ausentes y contenedor retirado.
- [x] Proceso versionado prepare/apply de adiciones: subbloque 49, 34 pruebas
      nuevas y regresión 105/1927; seis escenarios Mongo preparados, sin ejecutar.
- [x] Enlace opcional compartido al ciclo: subbloque 50, 31 pruebas nuevas y
      regresión 106/1958, sin provider real ni infraestructura. Callers probados
      con éxito/error sin fallback ni referencias guardadas tras fallo.
- [x] Selector/ensamblado preparados: subbloque 51, 44 pruebas nuevas y regresión
      107/2002, sin registro/activación del provider real o infraestructura.
- [x] Arnés de ensamblado preparado: subbloque 52, 12 casos Mongo añadidos (48
      compilados sin ejecutar) y 11 guardas nuevas sin conexión; regresión 107/2013.
- [x] OTP específico EMAIL/PHONE: subbloque 53, emisión/reenvío/verificación HTTP,
      persistencia y prueba de propósito único; 36 nuevas y regresión 110/2049.
      Faltan consumo con creación idempotente de solicitud, social y ensayo real.
- [x] Solicitudes pendientes idempotentes + consumo OTP: subbloque 54, creación,
      lista/detalle de participantes y avisos/outbox locales transaccionales;
      37 nuevas y regresión 113/2086, sin Mongo real o aceptación aplicada.
- [x] Bandeja/contador/leído: subbloque 55, permisos de propietario del aviso,
      primera fecha estable y proyección explícita; 33 nuevas y regresión 116/2119.
      Sin modificar solicitudes o entregar push.
- [x] Registro/baja/consulta de dispositivos: subbloque 56, credencial/revisión/
      idempotencia, rotación y aislamiento de cuentas; 46 nuevas y regresión 119/2165.
      Dos colecciones requeridas, sin worker/configuración Firebase o envíos reales.
- [x] Procesador interno de outbox/entregas: subbloque 57, permisos persistidos,
      retry solo ante rechazo explícito y baja por revisión; 44 nuevas, regresión
      121/2209. Fuera del grafo, sin proveedor/configuración o envío real.
- [x] Rechazo total del destinatario: subbloque 58, versión/idempotencia/claims/
      avisos transaccionales y consultas por estado/versión; 45 nuevas, regresión
      122/2254. Sin activar aceptación o infraestructura.
- [x] Arnés integrado OTP/solicitud/rechazo/notificaciones: subbloque 59, 39 casos
      compilados sin ejecutar; 35 guardas nuevas, regresión 123/2289. Propuesta de
      entorno concreto pendiente de autorización; ningún cambio funcional.
- [x] Validación real integrada: subbloque 60, 39/39 después de corregir CSOT/reloj
      solo de prueba; 118 DB verificadas ausentes y contenedor retirado. Regresión
      123/2291, sin cambios HTTP/propiedad o activación de push/aceptación.
- [x] Manifiesto/inspector y operador prepare/apply internos: subbloque 61, 15
      colecciones/38 índices, límites compartidos y DDL solo aditivo. Cinco casos
      Mongo nuevos preparados (44 totales), sin ejecución/autorización de este bloque.
- [x] Ensayo integrado del operador: subbloque 62, 44/44 en primera pasada, sin
      fixes; 44 DB verificadas ausentes y contenedor retirado. Sin migrar aplicación,
      cambiar contratos o activar aceptación/push.
- [x] Entrada standalone prepare/apply: subbloque 63, URI dedicada/review de target
      y plan, --execute explícito, saneamiento/cierre sin bootstrap. Tres escenarios
      nuevos compilados (47 totales), sin ejecución real en este bloque.
- [x] Ensayo de cliente standalone: subbloque 64, 47/47 en primera pasada sin fixes;
      47 DB verificadas ausentes y contenedor retirado. No subprocess conectado,
      migraciones de aplicación ni cambios HTTP/propiedad/activación.
- [x] Candidato interno de aceptación: subbloque 65, solicitud/conjunto completo y
      siete fuentes en snapshot; guarda inicial y épocas propuestas sin adquirir.
      52 nuevas; regresión 130/2437. Fuera del grafo, sin decisión/captura/aceptación.
- [x] Inicio atómico interno: subbloque 66, respuesta completa, preflight Mongo,
      reservas/cabeceras/ítems/claims/evento en la misma tx; recibo sin permiso de
      dispatch. 62 nuevas con dobles; validación real e integración HTTP pendientes.
- [x] Arnés opt-in de inicio/captura: subbloque 67, 45 preparados/compilados,
      36 guardas nuevas y regresión focalizada 6/200. Sin ejecución Mongo;
      entorno/operaciones concretos propuestos, pendientes de autorización específica.
- [x] Ensayo de inicio/captura: subbloque 68, 45/45 tras corregir getMore/CSOT con
      keyset singleBatch hasta vacío. 93 DB ausentes, contenedor retirado, permiso
      cerrado; regresión 132/2536. Sin aceptar públicamente o ejecutar S3 real.
- [x] Avance interno por ítem: subbloque 69, admisión transaccional bajo vínculo
      original y expectativa de revisión, una página explícita/progreso privado;
      45 nuevas, regresión 133/2581. Fuera del grafo; validación Mongo nueva pendiente.
- [x] Arnés de avance por ítem: subbloque 70, 18 escenarios adicionales/63 totales
      compilados, 3/108 sin conexión. Sin ejecución Mongo; entorno propuesto arriba.
- [x] Ensayo del avance por ítem: subbloque 71, 63/63 en primera pasada, 33.620 s;
      63 namespaces ausentes, contenedor retirado/27018 libre. Autorización cerrada.
- [x] Inspección de preparación por ítem sellado: bloque 72, 24 nuevas/3 suites
      y 157 pruebas focalizadas; identidad/conteos observados sin permiso de copias.
      Build, arneses y ESLint correctos. Sin infraestructura o impacto HTTP.
- [x] Definiciones puras de histórico/staging por archivo: bloque 73, 39 nuevas,
      3/117 focalizadas; refuerzo final 39/39. Build/ESLint correctos; sin permisos,
      persistencia, dispatch o infraestructura. Contrato centralizado en preparación.
- [x] Persistencia histórica por archivo: bloque 74, 44 nuevas y regresión
      seleccionada 135/2688; build/arneses correctos. Misma reserva/tx/fences y
      replay exacto; claimant anterior excluye esos archivos. Sin permiso o envío.
- [x] Arnés de persistencia histórica: bloque 75, 22 nuevos/85 totales compilados
      sin ejecutar Mongo; 3/119 sin conexión, ESLint correcto. Sin cambios de src.
- [x] Ensayo de intención histórica: bloque 76, 85/85 en primera pasada, 44.794 s;
      85 namespaces ausentes, contenedor retirado/27018 libre. Sin fixes y autorización cerrada.
- [x] Lector/observador histórico interno: bloque 77, 52 nuevas, 5/199 sin conexión,
      build/arneses/ESLint correctos. Snapshot sin fence y streaming HEAD/GET/HEAD;
      SDK explícito simulado, sin activación o persistencia de observaciones.
- [x] Persistencia de observación e intención de staging: bloque 78, 39 nuevas,
      3/138 focalizadas y regresión seleccionada 138/2781. Build/arneses/ESLint
      correctos; misma tx/fences originales, replay sin nueva lectura de objetos.
      Sin provider/HTTP, permisos, copias o infraestructura.
- [x] Arnés de observación/staging: bloque 79, 30 nuevos/115 totales compilados
      sin ejecutar Mongo; cinco guardas nuevas, 3/109 sin conexión y ESLint correctos.
- [x] Ensayo de observación/staging: bloque 80, 115/115 en primera pasada,
      71.699 s; 115 namespaces ausentes, contenedor retirado y puerto libre.
      Sin fixes de runtime/arnés; autorización utilizada y cerrada.
- [x] Contrato puro de digest del manifiesto: bloque 81, 48 nuevas, 5/205 sin
      conexión; build/arneses/ESLint correctos. Reutiliza builders, orden/counts/
      bindings/páginas vacías; sin lector/persistencia/infraestructura o permisos.
- [x] Lector/observador del manifiesto: bloque 82, 48 nuevas, 2/48 focalizadas;
      regresión seleccionada 141/2882. Build/arneses/ESLint correctos. Ocho fuentes,
      cada página/final bajo identidad original; sin fences/persistencia o infraestructura.
- [x] Persistencia del digest observado: bloque 83, 45 nuevas y regresión
      seleccionada 142/2927; build/arneses/ESLint correctos. Cabecera/CAS/fences
      originales, replay sin nuevo recorrido; sin consumo, permisos o infraestructura.
- [x] Arnés del recorrido/digest: bloque 84, 33 nuevos/148 totales compilados sin
      ejecutar Mongo; seis guardas nuevas, 3/108 sin conexión, ESLint correcto.
- [x] Observación de origen: bloque 85, 19 nuevas y 5/182 sin conexión;
      build/arneses/ESLint correctos. Reutiliza colector/lector, exige revisión
      original y SHA declarado; sin persistencia, fences, permisos o infraestructura.
- [x] Persistencia de origen: bloque 86, 47 nuevas, 7/301 focalizadas y regresión
      seleccionada 143/2999; build/arneses/ESLint correctos. Mismo store/CAS/fences
      originales, replay sin otro I/O; campo opcional, sin permisos o infraestructura.
- [x] Arnés de origen: bloque 87, 39 nuevos/187 totales compilados sin Mongo;
      seis guardas nuevas, 3/138 sin conexión, cierre 1/55 y ESLint correctos.
- [x] Ensayo de origen/manifiesto: bloque 88, 187/187 en primera pasada, 91.924 s;
      187 namespaces ausentes, contenedor retirado y 27018 libre. Sin fixes;
      autorización utilizada y cerrada, evidencia JSON centralizada.
- [x] Observación/persistencia de staging: bloque 89, 61 nuevas, 7/317 focalizadas
      y regresión seleccionada 144/3066; build/arneses/ESLint correctos. Componentes
      existentes, campo opcional y fences originales; sin copias o infraestructura.
- [x] Arnés de bytes de staging: bloque 90, 46 nuevos/233 totales compilados sin
      Mongo; seis guardas nuevas, 3/156 sin conexión y ESLint/formato correctos.
- [x] Ensayo de bytes de staging: bloque 91, 233/233 en primera pasada, 119.087 s;
      233 namespaces ausentes, contenedor retirado y 27018 libre. Sin fixes;
      autorización utilizada/cerrada y evidencia JSON centralizada.
- [x] Contrato de intentos físicos: bloque 92, auditoría y helper puro ligado a
      intenciones existentes. 38 nuevas, 3/135 sin conexión, build/arneses/ESLint
      correctos; sin persistencia, grants, transporte o infraestructura.
- [ ] Siguiente: puerta/declaraciones INTENDED persistidas con CAS/fences bajo
      reserva original y validación real de predecesores; grants siguen bloqueados
      hasta cobertura/conservación. Corte/efectos/retención pendientes;
      no habilitar copias por inferencia o reusar permisos persistidos.
- [ ] Medios: validar 120 casos del aplicador/ensamblado/regresión solo tras
      autorización específica, sin activar provider real antes. Cubrir efectos,
      tickets/BDA, retención y commit conjunto de negocio. No convertir V1 ni
      levantar guarda inicial o fabricar períodos CLOSED para probarlo.
- [ ] Integrar llamador operativo autorizado antes de intervenir; no ampliar
      recuperación a legacy/MAY_RUN/efectos remotos por tiempo/error, pues requieren
      evidencia distinta. Ensayos multinodo/red/S3 siguen pendientes. El impacto
      frontend permanece centralizado.
- [ ] Recuperación verificable de tokens/reservas, pruebas reales, activación
      de referencias y conservación/permisos históricos/limpieza segura antes
      de habilitar aceptación.
- [ ] Siguen pendientes: cuentas sociales, decisiones con aceptación, activación de worker/push,
      preparación/ensayo real de OTP/solicitudes/bandeja/dispositivos/push y prueba integral.

Los endpoints de descubrimiento, OTP, creación/lista/detalle de solicitudes pendientes
ya existen, junto a la decisión de rechazo total. La aceptación sigue sin habilitar.
No simular otras decisiones en Flutter ni confundir PENDING con propiedad aplicada o cierre del feature.
