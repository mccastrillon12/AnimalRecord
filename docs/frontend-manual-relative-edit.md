# Flutter · Edición y tutor creador del pariente manual

## Guardar cambios

Reutiliza el formulario de la ficha manual. Si la API devuelve `readOnly: true`, oculta **Guardar cambios** y **Editar foto**.
El tutor vigente obtiene `readOnly: false` al abrir la ficha desde su árbol
de origen, incluso después de un traspaso. `tutorName` identifica al creador.

Para guardar, usa el Bearer de la sesión y envía
`PATCH /animals/{treeAnimalId}/genealogy/manual-relatives/{manualId}`.
Toma `treeAnimalId` y el `id` manual de la ficha. En el JSON incluye
solo los campos que cambiaron entre `name`, `birthDate`, `sex`,
`isAlive` y `deathDate`.

```json
{ "name": "Lila mayor", "birthDate": "2022-05-12" }
```

- Usa fechas civiles `YYYY-MM-DD` y `MALE` o `FEMALE` para `sex`. Envía `null` para limpiar `birthDate`, `sex` o `deathDate`. Al marcarlo como vivo con `isAlive: true`, el servidor limpia la fecha de fallecimiento anterior.
- Tras `200`, recarga la ficha y la rama visible. Conserva el mismo ID manual y usa el nombre y la fecha de la respuesta vigente para renderizar el nodo.
- Conserva el PUT de foto existente. Ante `400`, deja el formulario abierto para corregir los campos. Ante `403` o `409`, recarga la ficha para revisar permisos o cambios concurrentes.

## Mostrar el tutor

Lee `tutorName` al abrir la ficha manual con los GET existentes. Las rutas
son relativas a `/animals/{animalId}/genealogy`.

- `GET /manual-relatives/{manualId}`. Incluye `familyBranchId` al abrir desde una rama compartida.
- `GET /connected/{relativeAnimalId}/manual-relatives/{manualId}?familyBranchId={branchId}`. Conserva `via` si se usó al abrir la rama.

Muestra `tutorName` en **Nombre del Tutor**. Si es `null`, muestra «No disponible».
En **ID AnimalRecord** conserva el texto «Animal no registrado en Animal Record».

**Prueba.** La cuenta A crea una cría, edita su nombre y fecha y vuelve al
árbol. Al abrir la rama confirmada, la cuenta B debe ver los datos
actualizados, el nombre de A y la ficha en solo lectura.
