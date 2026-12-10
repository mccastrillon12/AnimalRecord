# Flutter · Abrir la ficha de un hermano registrado

Usa el UUID del animal propio que abrió el árbol y el UUID del hermano.
La API reconoce un progenitor confirmado en común. Si ya tienes su UUID
registrado, también puedes enviarlo en `via`.

```http
GET /animals/{animalPropioId}/genealogy/connected/{hermanoId}?section=family-branches
GET /animals/{animalPropioId}/genealogy/connected/{hermanoId}?section=registered-links&via={progenitorId}
```

- Lee `animal.ownerName` para mostrar al tutor del hermano. Al armar la
  ficha desde una rama, conserva el `ownerName` de su miembro registrado.
  En un vínculo registrado, el campo está en `items[].animal.ownerName`.
- El campo es opcional. Respeta `readOnly` y deja vacío el nombre si el
  servidor lo omite. El correo y el celular se rigen por sus permisos.
- Un `404` indica que falta un camino confirmado y autorizado. También
  aplica si la cuenta que consulta fue tutora de un animal del camino y
  el animal sigue con otro tutor. Una raíz ajena devuelve `403`.

Prueba desde ambos hermanos y luego transfiere uno a otra cuenta de prueba.
El tutor autorizado debe ver el nombre vigente y la antigua cuenta debe
mantener la restricción de acceso. Para diagnosticar el caso de `AR-C072`,
registra el UUID propio, el del hermano y, si se envía, el del progenitor
que aparece en ambos `parentIds`.

## Edad aproximada

Lee el bloque `animal` de `GET /animals/{animalPropioId}/genealogy/connected/{hermanoId}`
con o sin `via`. Si `unknownBirthDate` es `true`, `birthDate` es `null` y
`approximateAgeMinMonths` y `approximateAgeMaxMonths` devuelven los límites
guardados en meses. `0` es un límite válido. Si falta uno de los límites,
Flutter debe tratarlo como dato ausente. Si hay fecha de nacimiento, usa
`birthDate` como hasta ahora.

## Sexo del familiar

- Ficha conectada de un hermano, progenitor, cría o pareja. Lee `animal.sex`.
- Vínculos registrados. Lee `items[].animal.sex`.
- Ramas familiares. Lee `root.sex`, `partner.sex` o `children[].sex` del miembro.
- Búsqueda por código. Lee `sex` en la coincidencia exacta o `items[].sex` en la búsqueda por prefijo.

Muestra `MALE` como «Macho», `FEMALE` como «Hembra» y `null` como «No disponible».
El campo corresponde al animal consultado y está disponible entre distintos
tutores con acceso autorizado.
