export type TextField = readonly [label: string, value: string | undefined];

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const html = (text: string) =>
  text.replace(/[&<>"']/g, (char) => escapes[char]);
const ASSETS = '/a/assets';
const initialCapital = (value: string) => {
  const text = value.trim();
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
};
const fieldValue = (label: string, value: string) =>
  /correo|email|e-mail/i.test(label) ? value.trim() : initialCapital(value);

function details(fields: readonly TextField[]) {
  const rows = fields.flatMap(([label, value]) => {
    if (!value?.trim()) return [];
    const displayed = html(fieldValue(label, value));
    const email = /correo|email|e-mail/i.test(label);
    return [
      `<div class="detail"><dt>${html(initialCapital(label))}</dt><dd${email ? ` class="email" title="${displayed}"` : ''}>${displayed}</dd></div>`,
    ];
  });
  return rows.length ? `<dl>${rows.join('')}</dl>` : '';
}

function familyIcon(family: string) {
  const normalized = family.toLocaleLowerCase('es');
  if (/felino|gato|feline|cat/.test(normalized)) return 'cat_icon.svg';
  if (/bovino|vaca|bovine|cattle/.test(normalized)) return 'bovino_icon.svg';
  if (/equino|caballo|equine|horse/.test(normalized)) return 'equino_icon.svg';
  return 'dog_icon.svg';
}

function photoUrl(value?: string) {
  const path = value?.trim();
  return path && /^\/a\/[\w-]+\/photo$/.test(path) ? path : undefined;
}

function layout(title: string, content: string) {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#091534">
  <script src="${ASSETS}/photo-fallback.js"></script>
  <title>${html(title)} | Animal Record</title>
  <style>
    @font-face{font-family:"Noto Sans";font-style:normal;font-weight:400;font-display:swap;src:url("${ASSETS}/NotoSans-Regular.ttf") format("truetype")}
    @font-face{font-family:"Noto Sans";font-style:normal;font-weight:600 700;font-display:swap;src:url("${ASSETS}/NotoSans-SemiBold.ttf") format("truetype")}
    @font-face{font-family:"Titillium Web";font-style:normal;font-weight:700;font-display:swap;src:url("${ASSETS}/TitilliumWeb-Bold.ttf") format("truetype")}
    :root{color-scheme:light;font-family:"Noto Sans",sans-serif;color:#2e3949;background-color:#091534;font-synthesis:none}
    *{box-sizing:border-box}
    body{position:relative;isolation:isolate;margin:0;min-height:100vh;min-height:100dvh;background-color:#091534;background-image:linear-gradient(to bottom,#091534 env(safe-area-inset-top,0px),transparent calc(80px + env(safe-area-inset-top,0px))),linear-gradient(195deg,#091534,#124775 95%);background-repeat:no-repeat;display:flex;flex-direction:column;padding-inline:env(safe-area-inset-left,0px) env(safe-area-inset-right,0px);font-size:14px;line-height:20px}
    /* Match the exposed canvas to the nearest edge without changing the gradient. */
    @supports (animation-timeline: scroll(root block)) {
      @keyframes share-canvas {
        0%, 50% { background-color:#091534 }
        95%, 100% { background-color:#124775 }
      }
      html,body {
        animation:share-canvas auto linear both;
        animation-timeline:scroll(root block);
      }
    }
    .header{padding:80px 16px 32px;padding-top:calc(80px + env(safe-area-inset-top,0px));text-align:center;color:#fff}
    .watermark{position:absolute;z-index:-1;pointer-events:none;top:calc(12px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);width:min(100%,480px);height:auto;max-height:296px}
    .brand{display:block;width:40px;height:30px;object-fit:contain;margin:0 auto}
    h1{font-family:"Titillium Web",sans-serif;font-size:20px;font-weight:700;line-height:25px;margin:14px 0 0}
    main{width:calc(100% - 44px);max-width:480px;margin:0 auto;padding:16px;border-radius:18px;background:#f0f8ff}
    .photo{aspect-ratio:1.64;margin:0 0 20px;border-radius:14px;overflow:hidden;position:relative;display:grid;place-items:center;background:#e8f3fb}
    .silhouette{width:72px;height:72px;background:#0072bb;mask:var(--family-icon) center/contain no-repeat;-webkit-mask:var(--family-icon) center/contain no-repeat}
    .animal-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;color:transparent}
    .silhouette:has(+ .animal-photo:not([hidden])){visibility:hidden}
    .information{background:#fff;border-radius:8px;padding:32px 16px;box-shadow:0 3px 8px #00000016}
    .information+.information{margin-top:20px}
    h2{font:600 14px/20px "Noto Sans",sans-serif;margin:0;overflow-wrap:anywhere}
    h2 span{color:#67c1ff}
    dl{margin:16px 0 0}
    .detail{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:8px;align-items:start}
    .detail+.detail{margin-top:8px}
    .contacts .detail{grid-template-columns:minmax(0,.9fr) minmax(0,1fr)}
    .contacts .email{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    dt{color:#a8afbd}dd{margin:0;color:#2e3949}dt,dd{overflow-wrap:anywhere}
    hr{border:0;border-top:1px solid #e8e9ec;margin:16px 0}
    footer{margin-top:auto;padding:22px 16px 34px;padding-bottom:calc(34px + env(safe-area-inset-bottom,0px));text-align:center;color:white}
    footer .brand{width:32px;height:22px}
    footer p{font-size:12px;font-weight:600;line-height:18px;letter-spacing:1.5px;margin:4px 0 0}
    .unavailable p{margin:0}
    @media(max-width:340px){main{width:calc(100% - 30px);padding:12px}.information{padding:24px 12px}}
  </style>
</head>
<body>
  <header class="header">
    <img class="watermark" src="${ASSETS}/R.svg" alt="" width="375" height="296">
    <img class="brand" src="${ASSETS}/Imagotipo_blanco.png" alt="Animal Record" width="40" height="30">
    <h1>${html(title)}</h1>
  </header>
  <main>${content}</main>
  <footer><img class="brand" src="${ASSETS}/Imagotipo_blanco.png" alt="" width="32" height="22"><p>ANIMAL RECORD</p></footer>
</body>
</html>`;
}

export function animalSharePage({
  animalName,
  ownerName,
  fields,
  contacts,
  photoPath,
  family,
}: {
  animalName: string;
  ownerName: string;
  fields: readonly TextField[];
  contacts: readonly TextField[];
  photoPath?: string;
  family?: string;
}) {
  const animalFamily =
    family ??
    fields.find(
      ([label]) => label.trim().toLocaleLowerCase('es') === 'familia',
    )?.[1] ??
    '';
  const icon = familyIcon(animalFamily);
  const photo = photoUrl(photoPath);
  const secondGroup = fields.findIndex(([label]) => label === 'Temperamento');
  const basic = secondGroup < 0 ? fields : fields.slice(0, secondGroup);
  const additional = secondGroup < 0 ? '' : details(fields.slice(secondGroup));
  return layout(
    'Información del animal',
    `
    <div class="photo">
      <div class="silhouette" role="img" aria-label="Silueta del animal" style="--family-icon:url('${ASSETS}/${icon}')"></div>
      ${photo ? `<img class="animal-photo" src="${html(photo)}" alt="Foto de ${html(animalName)}">` : ''}
    </div>
    <section class="information" aria-labelledby="animal"><h2 id="animal">Nombre <span>${html(initialCapital(animalName))}</span></h2>${details(basic)}${additional ? `<hr>${additional}` : ''}</section>
    <section class="information contacts" aria-labelledby="owner"><h2 id="owner">Propietario <span>${html(initialCapital(ownerName))}</span></h2>${details(contacts)}</section>`,
  );
}

export function unavailableSharePage(temporary = false) {
  return layout(
    'Ficha no disponible',
    `<section class="information unavailable"><p>${
      temporary
        ? 'No pudimos cargar la ficha. Intenta de nuevo en unos minutos.'
        : 'El enlace de esta ficha ya no está disponible.'
    }</p></section>`,
  );
}
