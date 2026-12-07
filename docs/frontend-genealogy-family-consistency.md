# Flutter · Una familia desde tres árboles

- Carga `GET /animals/{animalId}/genealogy/family-branches`. Usa
  `branch.id` como `familyBranchId` y el animal consultado como centro del
  árbol. `root` identifica el origen persistente de la rama. La misma rama
  puede llegar desde Zeus, Athena o Pelos con los mismos IDs.
- Dibuja cada vínculo parental desde `children[].parentIds`. Si Pelos
  trae `[zeusId]`, Athena puede figurar como pareja y la filiación de Pelos
  sigue siendo solo con Zeus. Usa `root.id` y `partner.id` como respaldo
  únicamente cuando una rama antigua omite el campo. Las altas nuevas de
  crías manuales y registradas lo devuelven explícitamente.
- `GET /animals/{animalId}/genealogy/registered-links` y
  `GET /animals/{rootId}/genealogy/connected/{relativeId}?section=registered-links`
  incluyen las parejas registradas confirmadas en ramas. Deduplica nodos por UUID
  del animal y las relaciones por sus extremos y tipo. Al combinar ambas
  secciones, representa una sola relación de pareja. Un vínculo de pareja
  procedente de una rama antigua puede omitir `createdAt`.
- Completa la pareja usando el `familyBranchId` de la rama que ya contiene
  a la cría. Tras una escritura o decisión, vuelve a consultar la rama,
  `registered-links` y las solicitudes autorizadas con
  `GET /animal-genealogy/requests?direction=OUTGOING&familyBranchId={id}&status=PENDING`
  desde la cuenta que envió la propuesta. Usa `direction=INCOMING` para la
  cuenta que recibe una solicitud. Muestra `pendingPartner` y las
  solicitudes pendientes por separado de la filiación confirmada.
- Si se repite una escritura, conserva el cuerpo y la misma
  `Idempotency-Key`. Renderiza desde las lecturas actualizadas al abrir
  los árboles. La vista conectada usa el animal autorizado original para
  acceder y el pariente consultado como centro visual.

## Prueba con Zeus, Athena y Pelos

1. Crea a Pelos en una rama de Zeus y agrega a Athena en esa misma rama.
   Con tres tutores, confirma la propuesta de pareja y después todos los
   consentimientos de filiación. Mientras falte alguno, Pelos conserva
   `[zeusId]`. Si se rechaza o se cancela esa propuesta, ese único
   progenitor sigue confirmado.
2. Tras la última aprobación, abre los tres árboles. Zeus y Athena se ven
   como pareja. Pelos ve a ambos como progenitores. Los tres reciben el
   mismo `familyBranchId`, un solo nodo para Pelos y los mismos
   `parentIds`. Repite el flujo creando primero la pareja.
