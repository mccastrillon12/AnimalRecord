# Flutter · Completar el segundo progenitor

## Completar la rama

Usa las rutas de pareja existentes con el `familyBranchId` y un
`Idempotency-Key` UUID. Para un progenitor manual o registrado propio
usa `POST /partner`. Para otro tutor usa `POST /partner-requests`.
Ambas rutas son relativas a
`/animals/{rootId}/genealogy/family-branches/{familyBranchId}`.

Después del alta o de una decisión, recarga las ramas y la bandeja de
solicitudes de la rama. Dibuja los vínculos con `children[].parentIds`.
Una cría de otro tutor puede seguir con un solo ID mientras se decide
la solicitud que generó el servidor. Muestra esa solicitud en la bandeja.
Si una rama antigua omite `parentIds`, usa la raíz y la pareja vigente.

## Corregir una cría ya guardada

Desde la raíz propia, muestra la acción si la rama tiene segundo
progenitor y la cría muestra únicamente el ID de la raíz.

- Cría registrada. Usa `POST /animals/{rootId}/genealogy/family-child-requests` con `{ familyBranchId, child: { type: "REGISTERED", animalId: childId }, linkExistingChild: true }`.
- Cría manual del árbol de origen. Usa `POST /animals/{rootId}/genealogy/family-branches/{familyBranchId}/manual-children/{manualId}/second-parent` con `Idempotency-Key`. Tras el `204`, recarga la rama y la bandeja para mostrar el vínculo confirmado o la solicitud.

**Prueba.** Completa la rama de Zeus con Athena y abre el árbol de Pelos.
Los dos deben mostrar `parentIds: [zeusId, athenaId]` tras las aprobaciones.
Repite con Athena manual y con Pelos de otro tutor. Reintenta con la
misma clave y comprueba que cada vínculo y solicitud se conservan una vez.
