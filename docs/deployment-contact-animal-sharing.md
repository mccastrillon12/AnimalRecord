# Despliegue de Contáctanos, ficha pública y política de privacidad

## Arquitectura y datos de operación

La imagen incluye `src/app/privacy/privacidad.html` en `dist/app/privacy/privacidad.html`. `GET /privacidad` sirve el documento completo sin autenticación, token de QR ni configuración adicional. Para actualizarlo, sustituir el HTML aprobado y desplegar la nueva imagen.

La imagen del backend contiene la plantilla HTML/CSS, las fuentes, el degradado, la marca y las siluetas. NestJS sirve `GET /a/{token}`, `GET /a/{token}/photo` y los recursos de marca bajo `GET /a/assets/{nombre}`. El proxy HTTPS existente en Lightsail publica ese mismo prefijo `/a/`. Flutter consume la API autenticada en su host actual y usa la URL absoluta devuelta por `POST /animals/{animalId}/share` para construir el QR. El proyecto publica su imagen Docker en GHCR a partir de `main`. [Despliegue actual](./application-map.md#despliegue-y-almacenamiento) · [Workflow](../.github/workflows/deploy.yml)

La ficha pública muestra la foto, nombre, código AR, familia, raza, sexo, estado reproductivo, edad, peso, temperamento, alergias, propósito y tipo de alimentación cuando existen. Del propietario muestra el nombre y los datos de contacto que active. La publicación de diagnósticos queda pendiente de confirmación.

| Configuración | Dónde se aplica | Valor |
| --- | --- | --- |
| `SUPPORT_CONTACT_EMAIL` | Entorno del servicio `app` | Buzón de recepción confirmado por AR. Una variable vacía deshabilita el envío. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM` | Entorno existente de `app` | SMTP habitual. `MAIL_FROM` debe ser un remitente autorizado por el proveedor. |
| `ANIMAL_SHARE_PUBLIC_ORIGIN` | Entorno del servicio `app` | Origen HTTPS elegido para el QR, por ejemplo `https://ficha.animalrecord.app`, sin ruta. Una variable vacía deshabilita la ficha. En local se acepta HTTP en loopback. |
| Configuración AWS S3 existente | Entorno del servicio `app` | El backend firma y lee la foto con su identidad actual. El navegador recibe la imagen por la ruta del QR. |

Al arrancar, el backend prepara `animal_public_shares`, con índices para el token base y los tokens de contacto, y `support_contact_operations`, con un índice TTL para recibos y límites de envío. Usa la conexión Mongo de la aplicación. No se necesita una migración manual para los QR anteriores. Se conservan sus URLs y muestran la ficha sin datos de contacto. El límite de envío es de cinco intentos por cuenta por bloque de 15 minutos. Los recibos conservan la huella del mensaje durante al menos 24 horas para controlar reintentos. El texto del formulario se entrega a SMTP.

## Subdominio y HTTPS

1. Elegir y confirmar el subdominio definitivo antes de distribuir códigos impresos. En el proveedor DNS del dominio, crear el registro `A` hacia la IPv4 estática de Lightsail. Si el host usa IPv6, publicar `AAAA` solo si verifica conectividad IPv6 hasta Nginx. Confirmar que HTTP y HTTPS llegan al proxy. [DNS de Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-dns-in-amazon-lightsail.html)
2. En Nginx Proxy Manager, añadir un **Proxy Host** para el subdominio. Copiar el upstream interno del proxy de la API que ya apunta a `app`, con su esquema y puerto actuales. En la pestaña **SSL**, solicitar un certificado para el subdominio y habilitar la redirección a HTTPS.
3. En **Nginx Proxy Manager → Proxy Hosts → Edit → Advanced**, ajustar la regla existente del host de la ficha para admitir `/a/` y la ruta exacta `/privacidad`. Mantener el acceso de ACME y el registro de acceso desactivado. Si ya existe el bloque, sustituir únicamente la condición.

   ```nginx
   access_log off;
   if ($uri !~ "^/(a/|privacidad$|[.]well-known/acme-challenge/)") {
       return 404;
   }
   ```

   Guardar y comprobar que Nginx acepta la configuración, que el host sigue mostrando su certificado y que `/docs` devuelve `404` en ese subdominio. Los tokens van en la URL. En las verificaciones y en soporte, usar un enlace de prueba y evitar guardar enlaces de animales en capturas o logs.

## Activar en el contenedor

1. Desde el directorio del Compose del servidor, identificar el servicio de la API y registrar la imagen vigente para una posible reversión. Los ejemplos usan `app`. Si la instalación usa el ejecutable `docker-compose`, usarlo en todos los comandos.

   ```bash
   docker compose config --services
   docker compose ps
   docker inspect --format '{{.Config.Image}} {{.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}}' "$(docker compose ps -q app)"
   ```

2. Confirmar que GHCR publicó la revisión aprobada. En el mismo origen de configuración del servicio `app`, agregar las dos variables nuevas con los valores confirmados. Si Compose las lee desde un archivo, comprobar que se pasan mediante `env_file` o `environment`. Mantener los valores de SMTP existentes. Guardar cualquier respaldo de configuración con los mismos permisos que el original.
3. Validar la sintaxis y recrear solo la API para cargar la configuración. `--no-deps` mantiene los demás servicios del Compose fuera de la recreación. La descarga usa la etiqueta o digest de imagen configurado en el servicio. En instalaciones donde Watchtower sigue `latest`, comprobar la revisión después del siguiente ciclo. [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/) · [Docker Compose config](https://docs.docker.com/reference/cli/docker/compose/config/)

   ```bash
   docker compose config --quiet
   docker compose pull app
   docker compose up -d --no-deps --force-recreate app
   docker compose ps app
   docker compose logs --since 5m app | grep -E 'animal-sharing-storage|support-contact-storage|support-contact-expiration'
   ```

   Esperar eventos `animal-sharing-storage-prepared` y `support-contact-storage-prepared`. Si aparece un fallo de preparación o del TTL, revisar permisos de Mongo para listar y crear las colecciones e índices y repetir la puesta en marcha tras corregir el motivo.

## Pruebas posteriores al despliegue

Abrir `https://ficha.animalrecord.app/privacidad` en incógnito, sustituyendo el host por el dominio real del QR. Comprobar que devuelve `200` y `text/html` con `curl -I`, que el logotipo se ve y que los enlaces `#terminos` y `#eliminar-cuenta` funcionan. El último abre la sección de solicitud por correo a `support@animalrecord.com`. Verificar que `/privacidad/otro` y `/docs` devuelvan `404` en ese host. [Enlaces para Flutter](./frontend-contact-animal-sharing.md#privacidad-y-términos).

1. Probar el host de la ficha con `curl -I https://ficha.animalrecord.app/a/prueba-inexistente`, sustituyendo el dominio de ejemplo. Debe responder `404`, con `Cache-Control: private, no-store` y `X-Robots-Tag` que incluya `noindex`. Un `502` apunta al upstream de Nginx. Un error de certificado apunta al host TLS o al DNS.
   Comprueba también que `/a/assets/Imagotipo_blanco.png` y `/a/assets/NotoSans-Regular.ttf` respondan `200`. Abre una ficha con foto y otra sin foto para comprobar el encuadre y la silueta.
2. Desde Flutter, generar un QR de prueba con ambos interruptores apagados y guardar su URL. Activar ambos y comprobar que el QR tiene una URL distinta. Abrir ambas URLs en incógnito y comprobar que solo la segunda muestra celular y correo. Repetir con cada interruptor por separado. Volver a la primera combinación debe recuperar su URL y conservar la visibilidad de los QR ya compartidos.
3. Usar dos cuentas y un animal de prueba para confirmar un traspaso. La URL y la foto anteriores deben devolver `404`. El nuevo tutor puede generar otra URL. Si el animal vuelve al tutor anterior, el QR de su primer período sigue inválido.
4. Enviar un mensaje con cada tipo de cuenta de prueba (correo, SSO y celular). En el buzón de AR, comprobar que los dos primeros incluyan `Correo: …` en el cuerpo y la misma dirección en `Reply-To`. El de celular incluye `Celular de contacto: …`. Repetir uno con el mismo `Idempotency-Key` y comprobar que se recibe una sola vez. `503` desde Contáctanos indica configuración ausente, almacenamiento indisponible o falta de confirmación SMTP. Mantener la clave del intento al consultar el resultado.

### Revisar el diseño móvil de la ficha

Abre un enlace de prueba desde WhatsApp y directamente en Safari de iOS y
Chrome de Android. Confirma que la marca de agua se vea completa, por
encima del título y fuera del área segura superior. Desplázate para que
las barras del navegador aparezcan y se oculten. Revisa el final de una
ficha corta y de una larga para confirmar que el fondo siga en diagonal
hasta debajo del pie. Si el cambio de color coincide con una barra del
navegador, comprueba si está dentro del documento o en la interfaz del
dispositivo.

## Desactivación y reversión

Para deshabilitar una función temporalmente, vaciar su variable en `app` y recrear solo ese servicio. Quitar el host público puede interrumpir también los QR que ya se distribuyeron. Conservar las colecciones para poder restablecer la configuración y los enlaces vigentes. Si se requiere revertir toda la revisión, configurar en `app` el tag inmutable o digest de la imagen anterior registrado en el despliegue. Coordinar el seguimiento de Watchtower de ese servicio con la estrategia de reversión para mantener la revisión seleccionada. Aplicar `docker compose up -d --no-deps --force-recreate app` y comprobar la revisión activa.
