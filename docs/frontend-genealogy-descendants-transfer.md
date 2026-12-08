# Flutter · Nietos y edición de la ficha manual tras un traspaso

## Actualizar nietos

Al abrir o refrescar el árbol del abuelo, vuelve a cargar las expansiones
visibles y permite volver a expandir cualquier cría registrada confirmada.
Una consulta previa sin descendientes puede cambiar.

```http
GET /animals/{abueloId}/genealogy/connected/{criaId}?section=family-branches
```

- Dentro de `items`, muestra como nietos los `children` cuyos `parentIds` incluyen `criaId`. Recorre `nextCursor` y reutiliza los nodos por ID.
- Usa `section=registered-links` para los vínculos individuales. Un vínculo `CHILD` se lee desde la perspectiva de `criaId`. Para familiares manuales creados fuera de ramas, consulta `section=manual-relatives` y usa `relationship` y `anchorId`.
- Si exploras el árbol de un nieto registrado, conserva `abueloId` como raíz y consulta `GET /animals/{abueloId}/genealogy/connected/{nietoId}?via={criaId}&section=family-branches`. Para una cría manual en el mismo árbol, sus descendientes manuales se enlazan por `anchorId` en el árbol de origen.
- Prueba ambos órdenes. Vincula una cría sin descendientes, abre su expansión y agrega el primer nieto desde la cuenta de la cría. Refresca el árbol del abuelo y verifica que aparece. Repite con una cría que ya tenía un descendiente y comprueba que aparecen ambos.

## Editar un familiar manual recibido

Después de aceptar un traspaso, vuelve a cargar la ficha del familiar desde el árbol activo con el Bearer del nuevo tutor.

```http
GET /animals/{treeAnimalId}/genealogy/manual-relatives/{manualId}
PATCH /animals/{treeAnimalId}/genealogy/manual-relatives/{manualId}
```

- Con `readOnly: false`, habilita **Guardar cambios** y **Editar foto**. Usa el `treeAnimalId` y el `id` devueltos por la ficha. `tutorName` sigue mostrando a quien creó el registro.
- Envía por `PATCH` solo los campos modificados entre `name`, `birthDate`, `sex`, `isAlive` y `deathDate`. Mantén el PUT de foto existente, con `Idempotency-Key` e `If-Match` de la revisión actual. Tras `200`, refresca la ficha y las ramas visibles.
- Las fichas abiertas desde otro árbol, desde `connected` o desde el histórico quedan en solo lectura. Si el nuevo tutor abrió la ficha desde una rama conectada, abre la ficha activa desde su árbol de origen para editar.
- Verifica que el nuevo tutor pueda editar con el mismo `manualId` y que el tutor anterior conserve su copia histórica.
