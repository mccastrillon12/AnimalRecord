# Flutter · Reemplazar un progenitor registrado por uno manual

1. Desde el árbol de la cría, elimina al progenitor mediante
   `DELETE /animals/{childId}/genealogy/family-branches/{familyBranchId}/members/{parentId}?relationship=PARENT`.
   Al recibir `204`, recarga la rama. Usa su mismo `id`, aunque su
   `root` sea ahora el otro progenitor.
2. Desde **Agregar detalles** en el espacio libre, usa
   `POST /animals/{childId}/genealogy/family-branches/{familyBranchId}/partner`
   con el cuerpo de alta manual.

```json
{
  "type": "MANUAL",
  "childAnimalId": "<childId>",
  "details": { "name": "Nuevo progenitor" }
}
```

Envía el Bearer del tutor de la cría. Usa una `Idempotency-Key` UUID por
operación y conserva su clave y cuerpo ante un fallo de red. Con `201`
o `200`, recarga la rama y dibuja los dos progenitores a partir de
`children[].parentIds`.

El backend reconoce la aceptación que confirmó el vínculo registrado
del progenitor que permanece. Si la aprobación corresponde a un vínculo
anterior o a otro período de propiedad, la API puede devolver `409`.
En ese caso, refresca la rama y conserva en la vista al progenitor
confirmado.
