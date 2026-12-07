# Flutter · Fecha y ficha de parientes manuales

## Guardar y mostrar la fecha

- En el alta de una cría o pareja manual desde una rama, envía `birthDate` dentro de `details` cuando el usuario elija una fecha. Para `POST /manual-relatives`, envía `birthDate` en el cuerpo principal. Usa `YYYY-MM-DD`.
- Muestra `birthDate` debajo del nombre del miembro `MANUAL` en `GET /family-branches` y en la lectura conectada. El backend recupera las fechas ya guardadas usando el mismo ID. Si el campo falta, omite la fecha. Trata las fechas como días civiles, sin convertir su zona horaria.

## Abrir la ficha

Las rutas son relativas a `/animals/{animalId}/genealogy`. Usa el cliente autenticado y conserva el UUID del animal propio en `animalId`.

| Desde dónde se abre | Consulta |
| --- | --- |
| Pariente del árbol propio | `GET /manual-relatives/{manualId}` |
| Miembro de una rama abierta desde un animal propio | `GET /manual-relatives/{manualId}?familyBranchId={branchId}` |
| Miembro de una rama conectada | `GET /connected/{relativeAnimalId}/manual-relatives/{manualId}?familyBranchId={branchId}`. Reutiliza `via` si se usó para abrir la rama. |

- Usa el `id` del miembro manual como `manualId` y el `id` de la rama como `branchId`. En la ruta conectada, `relativeAnimalId` es el animal registrado desde el que se abrió la rama.
- Renderiza `name`, `birthDate`, `sex`, `isAlive` y `deathDate` cuando está registrada. Si llega `photoUrl`, úsala para mostrar la foto. Al vencer `photoExpiresIn` segundos, vuelve a pedir la ficha.
- Si `readOnly` es `true`, oculta **Guardar cambios** y **Editar foto**. Para las acciones ya disponibles en el árbol propio, utiliza `treeAnimalId` de la ficha. Ante `403` o `404`, muestra que la ficha ya no está disponible y vuelve a cargar la rama.

## Prueba de aceptación

Crea una cría con fecha, sexo y foto desde la cuenta A. Una vez confirmada la rama, ábrela desde la cuenta B. Verifica que la fecha coincide en el árbol y la ficha, que se ve la foto y que la ficha carece de acciones de edición. Repite con una cría ya guardada.
