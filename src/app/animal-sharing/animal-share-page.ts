type TextField = readonly [label: string, value: string | undefined];

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const html = (text: string) =>
  text.replace(/[&<>"']/g, (char) => escapes[char]);

function details(fields: TextField[]) {
  return `<dl>${fields.map(([label, value]) => (value ? `<div><dt>${html(label)}</dt><dd>${html(value)}</dd></div>` : '')).join('')}</dl>`;
}

function layout(title: string, content: string) {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | Animal Record</title>
  <style>
    :root{color-scheme:light;font-family:system-ui,sans-serif;color:#162437;background:#0e2744}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:linear-gradient(145deg,#101d37,#113f65)}
    header,footer{color:#fff;text-align:center;padding:1.3rem 1rem}
    header p,footer{font-weight:700;letter-spacing:.06em}
    h1{font-size:clamp(1.4rem,5vw,2rem);margin:.4rem 0}
    main{width:min(calc(100% - 1.5rem),39rem);margin:auto;padding:clamp(.75rem,3vw,1.25rem);border-radius:1rem;background:#edf6fc}
    .photo{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:.75rem;background:#dbeaf6;margin:0 0 1rem}
    section{background:white;border-radius:.75rem;padding:1rem clamp(1rem,4vw,1.75rem);box-shadow:0 2px 8px #122c4012}
    section+section{margin-top:1rem}
    h2{font-size:1.12rem;overflow-wrap:anywhere;margin:.2rem 0 .8rem}
    h2 span{color:#075d90}
    dl{margin:0}
    dl div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:.75rem;padding:.5rem 0;border-top:1px solid #ebf0f5}
    dt{color:#496074}dd{margin:0;overflow-wrap:anywhere}
  </style>
</head>
<body>
  <header><p>ANIMAL RECORD</p><h1>${title}</h1></header>
  <main>${content}</main>
  <footer>Animal Record</footer>
</body>
</html>`;
}

export function animalSharePage({
  animalName,
  ownerName,
  fields,
  contacts,
  photoPath,
}: {
  animalName: string;
  ownerName: string;
  fields: TextField[];
  contacts: TextField[];
  photoPath?: string;
}) {
  return layout(
    'Información animal',
    `${photoPath ? `<img class="photo" src="${html(photoPath)}" alt="Foto de ${html(animalName)}">` : ''}
    <section aria-labelledby="animal"><h2 id="animal">Nombre <span>${html(animalName)}</span></h2>${details(fields)}</section>
    <section aria-labelledby="owner"><h2 id="owner">Propietario <span>${html(ownerName)}</span></h2>${details(contacts)}</section>`,
  );
}

export function unavailableSharePage(temporary = false) {
  return layout(
    'Ficha no disponible',
    `<section><p>${
      temporary
        ? 'No pudimos cargar la ficha. Intenta de nuevo en unos minutos.'
        : 'El enlace de esta ficha ya no está disponible.'
    }</p></section>`,
  );
}
