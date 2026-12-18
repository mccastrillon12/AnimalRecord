# Flutter · Especie y fecha de nacimiento en Buscar ID

## Leer los resultados

Usa `GET /animals/{animalId}/genealogy/registered-animals` con el Bearer
de la sesión. Envía solo uno de estos parámetros.

| Parámetro | Dónde leer los campos |
| --- | --- |
| `code=AR-F004` | En el objeto de respuesta. |
| `q=AR-F00` | En cada objeto de `items`. |

Los campos se leen igual para animales propios y de otros tutores.
Sigue usando `id` como UUID al vincular.

- `species` contiene `DOG`, `CAT`, `BOVINE` o `EQUINE`. Recibe `null`
  si el backend no puede identificar la especie guardada.
- `birthDate` contiene una fecha civil `YYYY-MM-DD` cuando se conoce.
  Muéstrala en la vista previa y formatea la fecha usando el idioma de la
  app, sin convertirla de zona horaria. Si el campo no llega, muestra
  «No disponible» u oculta la fila según el diseño. La disponibilidad
  de esta fecha no condiciona la selección.

## Filtrar y vincular

Compara la especie del candidato con la de la ficha de origen antes de
seleccionar una pareja, un progenitor, una cría o un hermano registrado.
Si la ficha usa valores anteriores, normaliza `PERRO` a `DOG`, `GATO`
a `CAT`, `BOVINO` a `BOVINE` y `EQUINO` a `EQUINE`. Filtra o
deshabilita las especies incompatibles. Si falta alguna especie,
deshabilita la selección y muestra que no se pudo verificar el dato.
Usa el cuerpo actual de las operaciones de guardado.

Si una escritura o un `ACCEPT` en
`POST /animal-genealogy/requests/{requestId}/decision` devuelve HTTP 409,
usa `message` para mostrar el error correspondiente.

| `message` | Texto para mostrar |
| --- | --- |
| `GENEALOGY_SPECIES_MISMATCH` | Los animales deben ser de la misma especie. |
| `GENEALOGY_SPECIES_UNKNOWN` | No se pudo verificar la especie de uno de los animales. |

Si la interfaz actualizó el árbol o la solicitud antes de recibir la
respuesta, revierte el cambio visual o recarga el estado del backend.
La rama y las aprobaciones previas se conservan si la validación falla.

## Verificar en QA

1. Busca un animal de otro tutor por código exacto y por prefijo.
   Comprueba que se vean la misma especie y la misma fecha de nacimiento.
2. Busca un animal con nacimiento desconocido. Verifica que la ficha
   tolere la ausencia de `birthDate`.
3. Comprueba que un candidato de otra especie quede inhabilitado. Si la
   API rechaza un guardado o una aprobación con uno de los 409 anteriores,
   verifica el mensaje y que el árbol conserve sus vínculos confirmados.
