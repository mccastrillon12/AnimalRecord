# Flutter · Eliminar vínculos de una rama de genealogía

Desde el árbol del animal propio que inicia la acción, llama

```http
DELETE /animals/{animalId}/genealogy/family-branches/{familyBranchId}/members/{memberId}?relationship={relationship}
Authorization: Bearer <token del tutor>
Idempotency-Key: <uuid>
```

Usa el `id` de la rama y el `id` del miembro seleccionado. Para
`REGISTERED` es el UUID de su ficha. Para `MANUAL` es el UUID manual
que devuelve la rama. Envía el DELETE con el cuerpo vacío.

| Acción en pantalla | `animalId` de la ruta | `memberId` | `relationship` |
| --- | --- | --- | --- |
| Eliminar pareja | Silvestre | Athena | `PARTNER` |
| Eliminar progenitor | Pelos | Athena | `PARENT` |
| Eliminar cría de la unión | Silvestre o Athena | Pelos | `CHILD` |

- `PARTNER` libera la pareja. En las crías compartidas de esa rama,
  retira la filiación de la pareja eliminada y conserva la del progenitor
  que permanece.
- `PARENT` retira el progenitor elegido. Si ambos progenitores actuales
  estaban confirmados para esa cría, también libera la pareja. Cuando se
  retira la raíz y permanece otro progenitor registrado, ese progenitor
  pasa a `root` y el `familyBranchId` se conserva. Si se retira a la
  pareja manual de la rama, se retira también su registro manual.
- `CHILD` retira a la cría de esa unión y conserva la pareja. Las fichas
  registradas siguen disponibles con su UUID.
- Tras el `204`, recarga `family-branches` y `registered-links`.
  Dibujar el siguiente estado depende de `partner` y de los `parentIds`
  vigentes. Si la rama dejó de aparecer en la vista de un animal,
  retírala de esa vista.

Reintenta con la misma clave ante fallos de red. Si hay una pareja
pendiente o la rama cambió, la API puede devolver `409` y Flutter puede
recargarla antes de permitir otro intento. Si la separación dejaría
un progenitor manual como única raíz de la rama, la API devuelve `409`
porque la raíz de la rama debe ser registrada.

## Aviso en la campanita

La API guarda un aviso `ANIMAL_GENEALOGY_LINK_REMOVED` por tutor afectado,
incluido el que hizo la eliminación. Se lee con los llamados existentes
de `/notifications`.

```json
{
  "type": "ANIMAL_GENEALOGY_LINK_REMOVED",
  "animalId": "<animal propio del tutor que recibe el aviso>",
  "genealogyRemoval": {
    "familyBranchId": "<id de la rama modificada>",
    "actorName": "María Ruiz"
  }
}
```

Muestra `title` y `text` del aviso, o usa `genealogyRemoval.actorName`
si necesitas texto propio. Si falta el nombre, usa «Un tutor». Al tocar el
aviso, navega al árbol de `animalId` y refresca sus datos. La rama
modificada puede haber salido de ese árbol. El aviso es informativo y
queda disponible en la campanita.
