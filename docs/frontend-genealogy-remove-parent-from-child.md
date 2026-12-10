# Flutter · Eliminar un progenitor desde una cría con hermanos

Desde **Prog. 1** o **Prog. 2** de la cría registrada, conserva el llamado
existente. Usa su UUID en la ruta, el `familyBranchId` de la rama y el ID
del progenitor seleccionado. Este último puede ser registrado o manual.

```http
DELETE /animals/{childAnimalId}/genealogy/family-branches/{familyBranchId}/members/{parentId}?relationship=PARENT
Authorization: Bearer <token>
Idempotency-Key: <uuid>
```

- Si esa cría tiene a ambos progenitores confirmados de la rama, la acción
  separa a la pareja y retira al progenitor seleccionado de todas sus crías
  comunes. En la confirmación, indica al tutor que el cambio afecta a las
  crías en común. Un único `DELETE` aplica el cambio completo.
- Tras `204`, invalida las lecturas de Genealogía de quienes aparecían en la
  rama, incluidas las vistas conectadas en caché. Recarga `family-branches`
  y `registered-links` del animal abierto. Conserva los UUID devueltos y usa
  `children[].parentIds` para decidir qué líneas permanecen y qué espacio
  parental queda libre. `partner` pasa a `null` en la rama modificada.
- `root` pasa a ser el progenitor que permanece. Puede ser `MANUAL`. Para
  abrir su ficha desde una cría, usa el endpoint de detalle de pariente
  manual con `familyBranchId` y el UUID de `root`. Trata `treeAnimalId` como
  el origen de la ficha y respeta `readOnly`. La API devuelve `409` al intentar
  completar una pareja en una rama cuya única raíz es manual.
- Reutiliza la misma `Idempotency-Key` al repetir el envío. El aviso
  `ANIMAL_GENEALOGY_LINK_REMOVED` sigue entregándose en la campanita una vez
  por tutor afectado. Usa `genealogyRemoval.actorName` si muestras texto propio.

Prueba con Silvestre, Athena, Pelos, Luna y Max. Elimina a Athena desde Pelos
y comprueba que las tres crías conservan a Silvestre y los mismos IDs.
Repite quitando al otro progenitor y con un progenitor manual. Comprueba
también que los vínculos ajenos a la eliminación siguen disponibles.
