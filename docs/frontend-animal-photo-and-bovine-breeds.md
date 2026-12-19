# Flutter · Eliminar foto del animal y seleccionar raza bovina

## Eliminar foto

1. Cuando el tutor confirme la acción, enviar `DELETE /animals/{animalId}/profile-picture` con el token habitual y sin cuerpo.
2. Al recibir `204 No Content`, quitar la foto de la ficha y actualizar las vistas que la muestren. Un `204` también es válido si la foto ya se había quitado. Si se ocultó la foto mientras se esperaba la respuesta, restaurarla ante un error. Mostrar el éxito solo después del `204`.
3. Si la API devuelve `409`, recargar la ficha para recuperar la foto vigente antes de ofrecer un nuevo intento. Un `403` indica que la cuenta no puede editar ese animal.

Las versiones anteriores de Flutter pueden seguir enviando `PATCH /animals/{animalId}/profile-picture` con `{"finalUrl":""}`. La carga y la confirmación de una foto nueva siguen usando el flujo existente.

## Razas de bovino

1. Obtener los propósitos con `GET /catalogs/animal-purposes?speciesId={speciesId}` usando el ID de Bovino.
2. Al seleccionar Carne, Leche o Doble propósito, pedir `GET /catalogs/species/{speciesId}/breeds?purposeId={purposeId}`. Usar los nombres e IDs de la respuesta. Si cambia el propósito, volver a consultar las razas y conservar la selección solo si sigue disponible.
3. Después del despliegue, refrescar la caché local del catálogo al probar este cambio. El seeder completa las asociaciones en los registros existentes y conserva los IDs guardados en las fichas.

La lista base incluye 18 opciones para Carne, 10 para Leche y 10 para Doble propósito. **Mestizo comercial** y **Cebú** aparecen en los tres grupos con el mismo ID por raza.
