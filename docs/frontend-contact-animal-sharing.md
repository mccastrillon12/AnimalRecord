# Contáctanos y Compartir animal en Flutter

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
| Guardar interruptores | `PUT /animals/{animalId}/share` |
| Desactivar el enlace actual | `DELETE /animals/{animalId}/share` |

1. Al abrir **Compartir**, consultar `GET`. Si `url` es `null`, llamar `POST`. Ambos devuelven `{ url, showPhone, showEmail }`. Los valores iniciales son `false`. Repetir `POST` dentro del mismo período devuelve el mismo enlace y la configuración guardada.
2. Cargar el QR con la URL devuelta. Reutilizarla en **Copiar enlace**, **Compartir**, **Descargar QR** y **Ver Info**. **Ver Info** abre esa misma URL en el navegador, como lo haría alguien que escanea el código.
3. Enviar las dos preferencias booleanas en `PUT`, como `{ "showPhone": true, "showEmail": false }`. Mostrar el estado confirmado y conservar la misma URL. Al recibir `409`, recargar el estado del enlace. El celular o correo aparece si está disponible en el perfil del tutor y su interruptor está activado. La página muestra siempre el nombre del propietario.
4. `DELETE` responde `204`. Un `POST` posterior genera otro QR con ajustes iniciales. Al concluir un traspaso, el enlace anterior y su ruta de foto devuelven `404`. El nuevo tutor puede generar su enlace desde su propia ficha.

La página se renderiza en el backend y usa los datos vigentes. [Guía de publicación en Lightsail](./deployment-contact-animal-sharing.md).
