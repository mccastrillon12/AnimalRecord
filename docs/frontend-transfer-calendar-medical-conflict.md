# Flutter · Conflicto médico al aceptar un traspaso

En `POST /animal-transfers/{transferId}/decisions`, el `409` con el mensaje
`The owner must finish or discard pending medical work before acceptance`
significa que la validación encontró un documento médico sin estado final
para uno de los animales seleccionados. La aceptación queda pendiente.

- Muestra al destinatario «El tutor actual debe terminar o descartar el trabajo médico pendiente antes de que puedas aceptar el traspaso». El tutor que envía el animal resuelve el trabajo desde el flujo de documentos médicos que inició.
- Conserva la solicitud. Cuando el tutor termine o descarte el trabajo médico, vuelve a consultar el detalle del traspaso y permite aceptar con su versión vigente.
- Mantén los eventos de Agenda. Tras completar el cambio de dueño, refresca Agenda. El evento sigue en la cuenta que lo creó y deja de mostrar la asociación con el animal transferido. El nuevo tutor puede crear sus propios eventos.

El listado habitual de documentos de la ficha muestra los aceptados. Si el
tutor no encuentra el trabajo pendiente, soporte debe identificar el registro
en el entorno donde falló el traspaso. Distingue este mensaje de los demás `409`
de la ruta.
