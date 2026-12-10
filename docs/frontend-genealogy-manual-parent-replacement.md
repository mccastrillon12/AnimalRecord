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
o `200`, recarga la rama. El backend aplica el alta a todas las crías
elegibles. Si participan otros tutores, `pendingPartner.process` indica
las solicitudes que deben aprobar antes de actualizar `children[].parentIds`.
[Contrato de aprobaciones para alta manual](./frontend-genealogy-create-manual-parent.md#completar-desde-pareja-1-o-prog-2).
