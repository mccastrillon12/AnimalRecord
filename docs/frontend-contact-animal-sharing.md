# Contáctanos y Compartir animal en Flutter

## Privacidad y términos

Abrir en el navegador el enlace público del host del QR, sin JWT, parámetros de usuario ni token de animal. Usar el dominio confirmado del despliegue. Con `ficha.animalrecord.app` como ejemplo:

- Política de privacidad para la app y las dos tiendas — `https://ficha.animalrecord.app/privacidad`.
- Términos y condiciones — `https://ficha.animalrecord.app/privacidad#terminos`.
- Sección de solicitud por correo — `https://ficha.animalrecord.app/privacidad#eliminar-cuenta`. El botón abre el cliente de correo. El flujo de eliminación de cuenta dentro de la app queda pendiente.

Comprobar que los enlaces se abran sin sesión y que el navegador conserve el fragmento después de `#`.

## Contáctanos

Enviar `POST /support/contact` con la sesión del usuario y un UUID en `Idempotency-Key`. El cuerpo es `{ "message": "Texto del usuario" }`. Habilitar Enviar cuando el texto sin espacios al inicio y al final tenga entre 1 y 4000 caracteres. Bloquear el botón durante el envío y conservar el borrador si falla.

- `200 { "status": "SENT" }`. Mostrar la confirmación y limpiar el borrador. El servidor de correo aceptó el mensaje.
- `409`. Si la solicitud anterior está en curso, permitir comprobarla con la misma clave y el mismo texto. Generar una nueva clave cuando el usuario escriba un mensaje distinto.
- `429`. Mostrar que se alcanzó el límite de cinco envíos por cuenta en el bloque de 15 minutos.
- `503`. Mostrar que el estado del envío no pudo confirmarse. Conservar la clave al reintentar el mismo mensaje para evitar correos duplicados.

Para cuentas de correo o SSO con una dirección registrada, el backend incluye `Correo: …` en el texto que recibe soporte y usa la misma dirección en `Reply-To`. En una cuenta `PHONE`, incluye `Celular de contacto: …` en el texto. Flutter solo envía `message` y conserva el contrato existente.

## Compartir animal

Las rutas de gestión usan la sesión del tutor vigente.

| Acción | Ruta |
| --- | --- |
| Leer estado | `GET /animals/{animalId}/share` |
| Obtener o crear enlace | `POST /animals/{animalId}/share` |
| Seleccionar los datos visibles del QR | `PUT /animals/{animalId}/share` |
| Revocar todos los QR del período actual | `DELETE /animals/{animalId}/share` |

1. Al abrir **Compartir**, consultar `GET`. Si `url` es `null`, llamar `POST`. Ambos devuelven `{ url, showPhone, showEmail }`. Los valores iniciales son `false`. Repetir `POST` dentro del mismo período devuelve el mismo enlace y la configuración guardada.
2. Cargar el QR con la URL devuelta. Reutilizarla en **Copiar enlace**, **Compartir**, **Descargar QR** y **Ver Info**. **Ver Info** abre esa misma URL en el navegador, como lo haría alguien que escanea el código.
3. Enviar las dos preferencias booleanas en `PUT`, como `{ "showPhone": true, "showEmail": false }`. Esperar la respuesta y reemplazar la URL en **todas** las acciones y en la imagen del QR. Mantener las acciones de compartir deshabilitadas mientras se guarda el cambio. Si se cambian ambos interruptores rápidamente, aplicar las solicitudes en orden. Ante un error, volver al último estado confirmado o recargar con `GET`.
4. Cada combinación tiene su propia URL. Volver a una combinación recupera su QR. Los enlaces ya compartidos conservan su selección, incluso cuando se apagan los interruptores para generar otro QR. El nombre del propietario siempre aparece. El celular y el correo se muestran únicamente si están autorizados por ese enlace y registrados en el perfil. Los QR de la versión anterior quedan como enlaces sin datos de contacto.
5. `DELETE` responde `204` y revoca todos los QR del período, incluidos los que muestran datos de contacto. Un `POST` posterior genera otro QR con ambos interruptores apagados. Al concluir un traspaso, las URLs anteriores y sus rutas de foto devuelven `404`.

La página se renderiza en el backend y usa los datos vigentes. [Guía de publicación en Lightsail](./deployment-contact-animal-sharing.md).
