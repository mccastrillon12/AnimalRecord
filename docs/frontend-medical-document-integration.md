# Integracion frontend: documentos medicos con IA

> Actualización de transferencias, 2026-10-25: el polling ANALYZING y REJECT
> también pueden devolver 409 por reserva. No duplicar cargas ni interpretar ese
> error como estado médico terminal. GET completados/grupos individuales siguen
> disponibles; DELETE/normalización legacy coordinan todos los animales del registro.
> El rescate PDF espera todas sus cargas aun si una falla, conservando el fallback.
> Contrato anterior/nuevo y ajustes por ruta en
> [`frontend-animal-transfer-foundations.md`](./frontend-animal-transfer-foundations.md#subbloque-3-escrituras-en-curso-y-polling-médico).

> Para una guia de ejecucion corta destinada a la persona o IA que implementara
> el frontend, leer tambien
> [`frontend-medical-document-ai-handoff.md`](./frontend-medical-document-ai-handoff.md).
> Para implementar las etiquetas dinamicas en espanol, seguir
> [`frontend-medical-document-field-catalog.md`](./frontend-medical-document-field-catalog.md).
> Para implementar una categoria final diferente de la deteccion sin volver a
> ejecutar IA, seguir
> [`frontend-medical-document-category-override.md`](./frontend-medical-document-category-override.md).
> Para reemplazar una lectura durante 48 horas o quitar un documento de un
> solo animal, seguir la seccion "Reemplazo y eliminacion" de este documento.

## Proposito y audiencia

Este documento contextualiza a una IA o a un equipo que implemente el flujo de
documentos medicos en la aplicacion frontend de AnimalRecord.

Es una especificacion de integracion. Describe:

- Las reglas de negocio que el frontend no debe reinterpretar.
- Los endpoints reales del backend y sus contratos.
- El orden completo de solicitudes HTTP.
- El manejo del analisis asincrono y el polling.
- La revision humana, aceptacion y rechazo.
- La consulta posterior de datos estructurados desde MongoDB.
- La descarga opcional del archivo original.
- Los estados, errores, casos limite y restricciones actuales.

Antes de modificar estas reglas se debe leer
[`medical-document-strategy.md`](./medical-document-strategy.md). La
implementacion tecnica actual se describe en
[`medical-document-ai.md`](./medical-document-ai.md).

## Resumen ejecutivo

El flujo no consiste simplemente en subir un archivo y guardarlo.

1. El frontend conoce desde el inicio uno o varios animales.
2. Envia el archivo y, opcionalmente, la categoria desde la que se inicio la
   carga.
3. El backend responde `202 Accepted` y empieza un analisis asincrono en AWS.
4. El frontend consulta el documento por ID hasta que termine el analisis.
5. La IA puede detectar cero, una o varias categorias.
6. El usuario revisa los datos y elige exactamente una categoria final.
7. Si acepta, el frontend envia la extraccion completa ya validada y una
   asignacion por cada animal.
8. El backend guarda el archivo en la carpeta final de cada animal y conserva
   en MongoDB solo los datos estructurados de la categoria elegida.
9. Si rechaza, no se crean copias finales; el archivo temporal se elimina y el
   registro rechazado permanece en MongoDB para auditoria.
10. Las pantallas medicas consultan los datos aceptados en MongoDB. No necesitan
    descargar ni interpretar el archivo para mostrarlos.

La IA recomienda y extrae. El usuario siempre toma la decision final.

## Autenticacion y convenciones HTTP

Todos los endpoints de este documento requieren JWT:

```http
Authorization: Bearer <access-token>
```

No se debe fijar la URL del servidor en el codigo. Usar la variable de entorno
o configuracion de API del frontend:

```text
{API_BASE_URL}/medical-documents/...
```

Salvo la carga inicial, las solicitudes y respuestas usan
`application/json`. La carga inicial usa `multipart/form-data`.

El backend valida que el documento y todos los animales pertenezcan al usuario
autenticado. El frontend no debe confiar solo en IDs almacenados localmente.

## Categorias canonicas

Usar exactamente estos valores en red, estado y modelos:

```ts
export type MedicalDocumentCategory =
  | 'PRESCRIPTION'
  | 'MEDICAL_ORDER'
  | 'REFERRAL'
  | 'VACCINATION_CARD'
  | 'CLINICAL_HISTORY'
  | 'DIAGNOSTIC_IMAGE'
  | 'LABORATORY_RESULT'
  | 'OTHER';
```

Significado:

| Valor               | Pantalla o categoria                                            |
| ------------------- | --------------------------------------------------------------- |
| `PRESCRIPTION`      | Formula o prescripcion medica                                   |
| `MEDICAL_ORDER`     | Orden de examen, procedimiento, control o valoracion            |
| `REFERRAL`          | Remision veterinaria                                            |
| `VACCINATION_CARD`  | Carne, certificado o historial de vacunacion                    |
| `CLINICAL_HISTORY`  | Historia, ficha, resumen o expediente clinico                   |
| `DIAGNOSTIC_IMAGE`  | Imagen o estudio veterinario de diagnostico por imagen          |
| `LABORATORY_RESULT` | Informe veterinario de resultados de laboratorio                |
| `OTHER`             | Documento que no coincide de forma confiable con las anteriores |

`OTHER` es un fallback. No se presenta como una categoria medica detectada
junto a otras categorias, pero el usuario puede elegirla como categoria final.
Las imagenes diagnosticas usan `DIAGNOSTIC_IMAGE` y los informes aislados de
laboratorio usan `LABORATORY_RESULT`; ya no deben convertirse en `OTHER` ni en
`CLINICAL_HISTORY`. Otros tipos no soportados siguen usando `OTHER`. El frontend
no debe interpretar pixeles, comparar valores con referencias ni producir una
opinion clinica generada por IA.

Si el diseño muestra `DIAGNOSTIC_IMAGE`, `LABORATORY_RESULT` y `OTHER` dentro de
una pantalla comun llamada "Ayudas diagnosticas", la agrupacion es solo visual.
No fusionar sus enums, extracciones, filtros ni contratos de aceptacion.

## Conceptos que no deben mezclarse

### `requestedCategory`

Categoria opcional elegida antes del analisis.

- Si el usuario entra por la seccion "Formulas", enviar `PRESCRIPTION`.
- Si entra por "Ordenes", enviar `MEDICAL_ORDER`.
- Si entra por "Remisiones", enviar `REFERRAL`.
- Si entra por "Vacunas", enviar `VACCINATION_CARD`.
- Si entra por "Historia clinica", enviar `CLINICAL_HISTORY`.
- Si entra por "Imagenes diagnosticas", enviar `DIAGNOSTIC_IMAGE`.
- Si entra por "Resultados de laboratorio", enviar `LABORATORY_RESULT`.
- Si usa la carga general, omitir completamente el campo.

Este valor expresa contexto de navegacion. No obliga a la IA ni se convierte
automaticamente en la categoria final.

Nunca usar `requestedCategory` como fallback visual de
`primaryDetectedCategory`, ni agregarla a `detectedCategories`. Para un archivo
no medico cargado desde "Formulas", la UI debe mostrar que no hubo una
clasificacion confiable aunque `requestedCategory` sea `PRESCRIPTION`:

```json
{
  "requestedCategory": "PRESCRIPTION",
  "detectedCategories": [],
  "classificationOutcome": "UNCLASSIFIED",
  "extractionsByCategory": {
    "OTHER": {}
  }
}
```

En ese escenario puede mostrarse "Categoria seleccionada: Formula" y, por
separado, "Tipo detectado: Otro/no clasificado". La categoria que el usuario
confirme se mantiene en `selectedFinalCategory` hasta enviar la aceptacion.

### `detectedCategories`

Lista inmutable de categorias detectadas por la IA. Puede incluir confianza,
rango de paginas, resumen y evidencia. El frontend solo la muestra; nunca debe
editarla para representar la decision del usuario.

### `primaryDetectedCategory`

Recomendacion de la IA sobre el proposito principal del archivo. Puede no
existir cuando el archivo no se clasifico con suficiente confianza.

### `finalCategory`

Unica categoria confirmada por el usuario durante la aceptacion. Controla:

- La carpeta final del archivo.
- El codigo, los filtros y la agrupacion documental.
- La vista medica en la que aparecera el documento.

El usuario puede elegir la categoria solicitada, una detectada, la principal,
`OTHER` o cualquier otra categoria valida. La deteccion no impone la decision.
`finalCategory` puede ser diferente de `validatedExtraction.documentType`; este
ultimo conserva el contrato de los datos que realmente se revisaron.

### `classificationOutcome`

```ts
export type ClassificationOutcome =
  | 'MATCH'
  | 'MISMATCH'
  | 'MATCH_WITH_ADDITIONAL'
  | 'MULTIPLE'
  | 'DETECTED'
  | 'UNCLASSIFIED';
```

| Resultado               | Interpretacion de UI                                      |
| ----------------------- | --------------------------------------------------------- |
| `MATCH`                 | La categoria solicitada fue la unica detectada            |
| `MISMATCH`              | La categoria solicitada no fue detectada; se detecto otra |
| `MATCH_WITH_ADDITIONAL` | Se detecto la solicitada y tambien otras                  |
| `MULTIPLE`              | Carga general con varias categorias detectadas            |
| `DETECTED`              | Carga general con una categoria detectada                 |
| `UNCLASSIFIED`          | No se detecto una categoria medica confiable              |

Una diferencia genera una advertencia y una eleccion, no un rechazo automatico.

## Maquina de estados

```ts
export type MedicalDocumentStatus =
  | 'PENDING_UPLOAD'
  | 'ANALYZING'
  | 'REVIEW_PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'FAILED';
```

```mermaid
stateDiagram-v2
    [*] --> ANALYZING: POST /analyze devuelve 202
    ANALYZING --> ANALYZING: GET /medical-documents/{id}
    ANALYZING --> REVIEW_PENDING: AWS termina correctamente
    ANALYZING --> FAILED: AWS o lectura de resultado falla
    REVIEW_PENDING --> ACCEPTED: PUT /review con ACCEPT
    REVIEW_PENDING --> REJECTED: PUT /review con REJECT
    ACCEPTED --> [*]
    REJECTED --> [*]
    FAILED --> [*]
```

Reglas de UI:

- Mostrar progreso y bloquear revision durante `ANALYZING`.
- Mostrar editor y decisiones solo durante `REVIEW_PENDING`.
- Mostrar confirmacion y navegar a la categoria final en `ACCEPTED`.
- Cerrar el flujo sin crear un documento visible para el animal en `REJECTED`.
- Mostrar un error recuperable en `FAILED`; actualmente no existe endpoint para
  reiniciar ese mismo registro.
- `PENDING_UPLOAD` es un estado interno/transitorio. Una respuesta exitosa del
  POST normalmente ya llega como `ANALYZING`.

No intentar aceptar o rechazar mientras el estado sea `ANALYZING`; el backend
respondera `409 Conflict` porque solo permite revisar `REVIEW_PENDING`.

## Contrato comun de respuesta

Todos los endpoints que devuelven un documento usan esta forma publica. Las
claves de S3 y los metadatos internos de AWS nunca se exponen.

```ts
export interface MedicalDocumentResponse {
  id: string;
  documentGroupId: string;
  animalIds: string[];
  originalFileName: string;
  description?: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/tiff';
  fileSize: number;
  status: MedicalDocumentStatus;
  requestedCategory?: MedicalDocumentCategory;
  primaryDetectedCategory?: MedicalDocumentCategory;
  detectedCategories: DetectedCategory[];
  classificationOutcome?: ClassificationOutcome;
  extractionsByCategory: Partial<
    Record<MedicalDocumentCategory, MedicalDocumentExtraction>
  >;
  finalCategory?: MedicalDocumentCategory;
  documentCode?: string;
  documentSequence?: number;
  documentCountryCode?: string;
  validatedExtraction?: MedicalDocumentExtraction;
  assignments: MedicalDocumentAssignment[];
  version: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  acceptedAt?: string;
  replacementDeadline?: string;
  canReplace: boolean;
  replacementOfDocumentId?: string;
  rejectionReason?: 'INCORRECT_INFORMATION' | 'WRONG_ANIMAL' | 'OTHER';
  rejectionComment?: string;
}

export interface DetectedCategory {
  category: MedicalDocumentCategory;
  confidence?: number; // 0..1
  pageStart?: number; // basado en 1 e inclusivo
  pageEnd?: number; // basado en 1 e inclusivo
  summary?: string; // legado; los analisis nuevos no lo completan
  evidence?: string;
}
```

`version` implementa bloqueo optimista. Nunca asumir que siempre vale `1`.
Enviar en la revision el ultimo valor recibido por GET.

## Contrato de extraccion

```ts
export interface ExtractionSource {
  page?: number;
  text?: string;
}

export interface ExtractedItemBase {
  id: string;
  confidence?: number;
  source?: ExtractionSource;
}

export interface ExtractedDiagnosis extends ExtractedItemBase {
  name: string;
  code?: string;
  notes?: string;
}

export interface ExtractedMedication extends ExtractedItemBase {
  name: string;
  activeIngredient?: string;
  presentation?: string;
  dose?: string;
  route?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface ExtractedVaccination extends ExtractedItemBase {
  name: string;
  diseasesCovered?: string[];
  brand?: string;
  manufacturer?: string;
  vaccineType?: string;
  lot?: string;
  lotExpirationDate?: string;
  applicationDate?: string;
  nextDoseDate?: string;
  route?: string;
  applicationSite?: string;
  tagNumber?: string;
  veterinarian?: string;
}

export interface ExtractedMedicalOrder extends ExtractedItemBase {
  name: string;
  orderType?: string;
  instructions?: string;
  priority?: string;
}

export interface ExtractedDiagnosticResult extends ExtractedItemBase {
  name: string;
  date?: string;
  result?: string;
  interpretation?: string;
  status?: string;
}

export interface ExtractedDiagnosticImage extends ExtractedItemBase {
  name: string;
  modality?: string;
  studyDate?: string;
  studyTime?: string;
  studyDescription?: string;
  bodyRegion?: string;
  projection?: string;
  laterality?: string;
  marker?: string;
  seriesNumber?: string;
  imageNumber?: string;
  accessionNumber?: string;
  calibrationStatus?: string;
  reportedTechnique?: string;
  reportedFindings?: string;
  reportedConclusion?: string;
  reportedDiagnosis?: string;
}

export interface ExtractedLaboratoryResult extends ExtractedItemBase {
  name: string;
  panel?: string;
  result?: string;
  unit?: string;
  referenceRange?: string;
  flag?: string;
  method?: string;
  technicalDetails?: string;
}

export interface ExtractedLaboratoryReport {
  reportNumber?: string;
  orderNumber?: string;
  specimenType?: string;
  specimenStatus?: string;
  collectionDate?: string;
  receivedDate?: string;
  reportDate?: string;
  analysisDate?: string;
  methods?: string[];
  equipment?: string[];
  analysts?: string[];
  reviewers?: string[];
  reportedComments?: string[];
  confidence?: number;
  source?: ExtractionSource;
}

export interface ExtractedClinicalHistory {
  reasonForConsultation?: string;
  anamnesis?: string;
  physicalExam?: string;
  vitalSigns?: string[];
  clinicalFindings?: string[];
  evolution?: string;
  treatmentPlan?: string;
  recommendations?: string[];
  followUp?: string;
  prognosis?: string;
  confidence?: number;
  source?: ExtractionSource;
}

export interface ExtractedReferral {
  reason?: string;
  destination?: string;
  specialty?: string;
  clinicalSummary?: string;
  confidence?: number;
  source?: ExtractionSource;
}

export interface ExtractedPatient {
  name?: string;
  identifier?: string;
  species?: string;
  breed?: string;
  sex?: string;
  color?: string;
  size?: string;
  reproductiveStatus?: string;
  age?: string;
  birthDate?: string;
  weight?: string;
  microchip?: string;
}

export interface ExtractedOwner {
  name?: string;
  identification?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface MedicalDocumentExtraction {
  documentType: MedicalDocumentCategory;
  documentTypeConfidence?: number;
  summary?: string; // legado; no mostrar ni completar en analisis nuevos
  reportedSummary?: string;
  reportedRecommendations?: string;
  reportedObservations?: string;
  documentDate?: string;
  issuer?: {
    name?: string;
    clinic?: string;
    professionalId?: string;
  };
  patient?: ExtractedPatient;
  owner?: ExtractedOwner;
  patientHints: string[];
  diagnoses: ExtractedDiagnosis[];
  medications: ExtractedMedication[];
  vaccinations: ExtractedVaccination[];
  medicalOrders: ExtractedMedicalOrder[];
  clinicalHistory?: ExtractedClinicalHistory;
  diagnosticResults?: ExtractedDiagnosticResult[];
  diagnosticImages?: ExtractedDiagnosticImage[];
  laboratoryReport?: ExtractedLaboratoryReport;
  laboratoryResults?: ExtractedLaboratoryResult[];
  referral?: ExtractedReferral;
  additionalFields: Record<string, unknown>;
  warnings: string[];
}

export interface MedicalDocumentAssignment {
  animalId: string;
  extractedItemIds: string[];
}
```

Aunque algunas secciones no apliquen, estas propiedades siempre son arreglos y
deben enviarse durante la aceptacion:

- `patientHints`
- `diagnoses`
- `medications`
- `vaccinations`
- `medicalOrders`
- `warnings`

`additionalFields` tambien es obligatorio y puede enviarse como `{}`.

`patient` y `owner` son objetos opcionales. El frontend debe mostrar sus datos
por nombre de propiedad y omitir campos ausentes. `patientHints` se conserva
solo para compatibilidad o fragmentos no mapeados: nunca interpretar su orden
como nombre, especie, raza, edad u otro significado.

### Renderizado seguro de imagenes diagnosticas

- Renderizar `diagnosticImages[]` como metadatos y texto visible del estudio.
- Mostrar `reportedTechnique`, `reportedFindings` y `reportedConclusion` como
  texto transcrito del informe, sin resumirlo ni reinterpretarlo.
- `reportedDiagnosis` solo se muestra como diagnostico reportado en el archivo;
  nunca se copia a `diagnoses` ni se aplica automaticamente al animal.
- No generar hallazgos, impresiones, pronosticos o recomendaciones observando la
  imagen. El archivo original puede abrirse mediante la URL temporal de descarga.
- Si el usuario cambia solamente `finalCategory`, seguir solicitando el catalogo
  y renderizando los campos con `validatedExtraction.documentType`. Por ejemplo,
  un informe ecografico puede archivarse bajo `LABORATORY_RESULT` y conservar
  una extraccion estructural `DIAGNOSTIC_IMAGE` con todo su texto reportado.

### Renderizado seguro de resultados de laboratorio

- Mostrar `laboratoryReport` como metadatos generales y
  `laboratoryResults[]` como tabla editable durante `REVIEW_PENDING`.
- Columnas sugeridas: `panel`, `name`, `result`, `unit`, `referenceRange`,
  `flag`, `method` y `technicalDetails`.
- Todos los valores son texto. No convertir separadores decimales ni unidades.
  Un rango puede llegar como `5,5 8,5`; debe mostrarse tal como lo entrega el
  backend, sin calcular limites ni estados.
- `flag` solo contiene un marcador impreso. Mostrarlo separado de `result` y no
  traducir `*`, `H`, `L`, `+` o `-` como alto, bajo, normal o anormal.
- `laboratoryReport.reportedComments` contiene texto atribuido al laboratorio o
  profesional. Puede mostrarse como comentario reportado, nunca como diagnostico
  general del animal ni como opinion de la aplicacion.

## Flujo HTTP completo

### Paso 1: seleccionar animales, archivo y contexto

Antes de cargar:

- Debe existir al menos un `animalId`.
- Cada ID debe ser UUID v4.
- Se permiten PDF, JPEG, PNG y TIFF.
- El limite de la aplicacion es 10 MB.
- Enviar siempre el archivo original. Para JPEG y PNG el backend ejecuta primero
  la clasificacion `IMAGE` y, cuando corresponde, usa un PDF temporal para una
  segunda clasificacion `DOCUMENT`. El frontend no debe convertirlo, cambiar su
  MIME ni reemplazar la imagen; debe mantener el polling mientras siga
  `ANALYZING`.
- Para PDF, el backend puede ejecutar una segunda validacion visual limitada
  cuando el resultado no sea reconocido o parezca historia clinica pero carezca
  de contenido clinico real. Las historias clinicas sustantivas finalizan sin
  esa segunda etapa. El frontend no convierte el PDF ni inicia otra carga:
  conserva el mismo `documentId` y continua el polling mientras reciba
  `ANALYZING`.
- Validar tamano y tipo en frontend mejora la experiencia, pero el backend
  vuelve a validar el MIME y la firma binaria real.

Una extension renombrada no es suficiente. Por ejemplo, un archivo que se llame
`.pdf` pero contenga bytes de una imagen sera rechazado.

### Paso 2: iniciar el analisis

```http
POST /medical-documents/analyze
Content-Type: multipart/form-data
Authorization: Bearer <token>
```

Campos:

| Campo               | Obligatorio | Forma                        |
| ------------------- | ----------- | ---------------------------- |
| `file`              | Si          | Archivo binario              |
| `animalIds`         | Si          | Uno o mas UUID               |
| `requestedCategory` | No          | Categoria canonica           |
| `description`       | No          | Texto, maximo 500 caracteres |

El backend acepta `animalIds` como arreglo JSON, campo repetido o UUID separados
por comas. La forma recomendada para React Native es un arreglo JSON:

```ts
const formData = new FormData();
formData.append('file', {
  uri: selectedFile.uri,
  name: selectedFile.name,
  type: selectedFile.mimeType,
} as never);
formData.append('animalIds', JSON.stringify(animalIds));

if (requestedCategory) {
  formData.append('requestedCategory', requestedCategory);
}

const normalizedDescription = (description ?? '').trim();
if (normalizedDescription) {
  formData.append('description', normalizedDescription);
}

const response = await api.post<MedicalDocumentResponse>(
  '/medical-documents/analyze',
  formData,
  { headers: { 'Content-Type': 'multipart/form-data' } },
);
```

Nota para clientes HTTP: cuando la libreria agrega el boundary automaticamente,
es preferible no escribir manualmente el encabezado `Content-Type`.

`description` es una nota del usuario. El backend elimina espacios externos,
trata una cadena vacia como ausente, la persiste y la devuelve. No se utiliza
para influir en la clasificacion ni en la extraccion de IA.

Respuesta exitosa:

```http
202 Accepted
```

```json
{
  "id": "6332e182-3347-4728-b15f-5d1529f73092",
  "animalIds": ["bd4023d6-c745-4d29-9a61-4da558744b5f"],
  "originalFileName": "Formula 3.pdf",
  "description": "Control veterinario de agosto",
  "mimeType": "application/pdf",
  "fileSize": 345516,
  "status": "ANALYZING",
  "requestedCategory": "PRESCRIPTION",
  "detectedCategories": [],
  "extractionsByCategory": {},
  "assignments": [],
  "version": 1,
  "createdAt": "2026-08-08T00:25:52.775Z",
  "updatedAt": "2026-08-08T00:25:53.000Z"
}
```

Guardar inmediatamente el `id`. Es la unica forma actual de retomar un analisis
no aceptado, porque el endpoint de lista por animal devuelve solo documentos
aceptados.

No repetir automaticamente el POST ante timeout. Actualmente no existe una
clave de idempotencia proporcionada por el frontend; un reintento puede crear
otro registro si el servidor alcanzo a recibir la primera solicitud.

### Paso 3: consultar el analisis asincrono

```http
GET /medical-documents/{documentId}
Authorization: Bearer <token>
```

Este GET no es una lectura pasiva mientras el estado sea `ANALYZING`: tambien
consulta AWS y, cuando el trabajo termina, consolida y persiste el resultado.
Por eso el polling del frontend forma parte del flujo actual.

Estrategia recomendada:

1. Hacer el primer GET entre 1 y 2 segundos despues del POST.
2. Mientras responda `ANALYZING`, esperar antes del siguiente GET.
3. Usar intervalos aproximados de `2 s`, `3 s` y luego `5 s` como maximo.
4. Nunca enviar dos GET simultaneos para el mismo documento.
5. Pausar polling cuando la app pase a segundo plano.
6. Reanudarlo al volver, usando el `documentId` guardado.
7. Detenerlo en `REVIEW_PENDING`, `FAILED`, `ACCEPTED` o `REJECTED`.
8. Cancelar timers y `AbortController` al desmontar la pantalla.

Pseudocodigo:

```ts
async function pollMedicalDocument(
  documentId: string,
  signal: AbortSignal,
): Promise<MedicalDocumentResponse> {
  const delays = [2000, 3000, 5000];
  let attempt = 0;

  while (!signal.aborted) {
    const document = await api.get<MedicalDocumentResponse>(
      `/medical-documents/${documentId}`,
      { signal },
    );

    if (document.status !== 'ANALYZING') return document;

    const delay = delays[Math.min(attempt, delays.length - 1)];
    await sleep(delay, signal);
    attempt += 1;
  }

  throw new DOMException('Polling cancelled', 'AbortError');
}
```

No imponer un timeout corto que haga perder el flujo. Si la espera supera el
tiempo de UX definido por producto, ofrecer "Continuar esperando" o "Revisar
mas tarde" y conservar el ID. No crear otra carga de forma automatica.

Respuesta final de ejemplo:

```json
{
  "id": "6332e182-3347-4728-b15f-5d1529f73092",
  "animalIds": ["bd4023d6-c745-4d29-9a61-4da558744b5f"],
  "status": "REVIEW_PENDING",
  "requestedCategory": "PRESCRIPTION",
  "primaryDetectedCategory": "PRESCRIPTION",
  "detectedCategories": [
    {
      "category": "PRESCRIPTION",
      "confidence": 0.67327315,
      "pageStart": 1,
      "pageEnd": 1,
      "evidence": "Formula Medica"
    }
  ],
  "classificationOutcome": "MATCH",
  "extractionsByCategory": {
    "PRESCRIPTION": {
      "documentType": "PRESCRIPTION",
      "documentDate": "2024-06-20",
      "patient": {
        "name": "EITHAN",
        "species": "Canino",
        "breed": "Samoyedo"
      },
      "patientHints": [],
      "diagnoses": [],
      "medications": [],
      "vaccinations": [],
      "medicalOrders": [],
      "additionalFields": {},
      "warnings": []
    }
  },
  "assignments": [],
  "version": 1
}
```

### Paso 4: presentar la clasificacion

La pantalla debe separar visualmente:

- Categoria seleccionada inicialmente.
- Categoria principal sugerida por la IA.
- Todas las categorias detectadas.
- Advertencia de coincidencia o diferencia.
- Rango de paginas y evidencia, cuando existan.
- Selector de categoria final controlado por el usuario.

Comportamiento sugerido:

- `MATCH`: preseleccionar la categoria solicitada.
- `MISMATCH`: explicar que se detecto otra categoria y ofrecer conservar la
  seleccion original o usar la detectada.
- `MATCH_WITH_ADDITIONAL`: preseleccionar la solicitada, pero mostrar las
  categorias adicionales.
- `DETECTED`: preseleccionar la unica categoria detectada.
- `MULTIPLE`: preseleccionar la principal solo como sugerencia y exigir
  confirmacion explicita.
- `UNCLASSIFIED`: no afirmar que el archivo es invalido; permitir elegir una
  categoria y completar manualmente sus campos.

El usuario debe poder cambiar la seleccion antes de aceptar.

### Paso 5: construir el editor de revision

Mantener dos selecciones independientes:

```ts
selectedFinalCategory; // donde se archivara el documento
selectedExtractionCategory; // contrato de los datos que se revisan
```

Inicializar `selectedExtractionCategory` con `primaryDetectedCategory`, la
primera categoria detectada o `OTHER`, segun disponibilidad. El borrador se crea
como una copia profunda de:

```ts
document.extractionsByCategory[selectedExtractionCategory];
```

No modificar la respuesta original ni `detectedCategories`. Si el usuario
cambia solamente `selectedFinalCategory`, conservar el borrador y su
`documentType`; no extraer, convertir, eliminar ni renombrar campos. Si ya
existe una extraccion para la nueva categoria, la interfaz puede ofrecer al
usuario cambiar tambien el contenido que esta revisando, pero son decisiones
separadas y explicitas.

La aceptacion envia el objeto completo, no un patch. El usuario puede:

- Corregir texto.
- Eliminar datos incorrectos.
- Agregar datos legibles que la IA omitio.
- Dejar vacios campos no presentes.

Los IDs de items deben ser estables y unicos entre diagnosticos, medicamentos,
vacunas, ordenes, resultados diagnosticos, imagenes diagnosticas y resultados de
laboratorio. Si el usuario agrega una fila, generar un ID unico y conservarlo
hasta enviar la revision.

No usar `patient`, `owner` ni `patientHints` para cambiar automaticamente los
animales asociados. Los animales ya fueron elegidos antes de analizar.

### Paso 6A: aceptar

```http
PUT /medical-documents/{documentId}/review
Content-Type: application/json
Authorization: Bearer <token>
```

```json
{
  "decision": "ACCEPT",
  "documentVersion": 1,
  "finalCategory": "PRESCRIPTION",
  "validatedExtraction": {
    "documentType": "PRESCRIPTION",
    "documentDate": "2024-06-20",
    "issuer": {
      "name": "NATALIA LOPEZ",
      "clinic": "CISVET CLINICA VETERINARIA",
      "professionalId": "41611"
    },
    "patient": {
      "name": "EITHAN",
      "species": "Canino",
      "breed": "Samoyedo"
    },
    "patientHints": [],
    "diagnoses": [],
    "medications": [
      {
        "id": "medication-1",
        "name": "Flativet",
        "presentation": "suspension",
        "route": "oral",
        "frequency": "cada 12 horas"
      }
    ],
    "vaccinations": [],
    "medicalOrders": [],
    "additionalFields": {},
    "warnings": []
  },
  "assignments": [
    {
      "animalId": "bd4023d6-c745-4d29-9a61-4da558744b5f",
      "extractedItemIds": ["medication-1"]
    }
  ]
}
```

Ejemplo abreviado para aceptar resultados de laboratorio:

```json
{
  "decision": "ACCEPT",
  "documentVersion": 1,
  "finalCategory": "LABORATORY_RESULT",
  "validatedExtraction": {
    "documentType": "LABORATORY_RESULT",
    "patientHints": [],
    "diagnoses": [],
    "medications": [],
    "vaccinations": [],
    "medicalOrders": [],
    "laboratoryReport": {
      "orderNumber": "21010685",
      "reportedComments": ["* Resultado confirmado"]
    },
    "laboratoryResults": [
      {
        "id": "laboratory-result-1",
        "panel": "QUIMICA SANGUINEA",
        "name": "Urea",
        "result": "15",
        "unit": "mg/dl",
        "referenceRange": "24,0 60,0",
        "flag": "*"
      }
    ],
    "additionalFields": {},
    "warnings": []
  },
  "assignments": [
    {
      "animalId": "bd4023d6-c745-4d29-9a61-4da558744b5f",
      "extractedItemIds": ["laboratory-result-1"]
    }
  ]
}
```

Invariantes obligatorias:

- `documentVersion` es la ultima version recibida.
- `finalCategory` es obligatoria.
- `validatedExtraction.documentType` identifica el contrato de los datos y
  puede ser diferente de `finalCategory`.
- Debe existir exactamente una asignacion por cada `animalId` original.
- Un animal puede recibir cero items usando `extractedItemIds: []`, pero su
  asignacion sigue siendo obligatoria.
- Cada ID asignado debe existir en la extraccion validada.
- Los IDs de todos los items deben ser unicos.
- Si se elimina una fila del formulario, eliminar tambien su ID de todas las
  asignaciones.
- No mezclar dentro de una extraccion secciones incompatibles con su propio
  `documentType`.

Secciones estructuradas permitidas por categoria:

Los campos comunes son `reportedSummary`, `reportedRecommendations`,
`reportedObservations`, `documentDate`, `issuer`, `patient`, `owner`,
`patientHints`, `additionalFields` y `warnings`. Los tres campos `reported*`
solo contienen texto escrito en el archivo; el frontend nunca los genera ni
usa el campo legado `summary` como contenido medico. `patient` y `owner` pueden
editarse durante la revision, pero solo deben contener informacion visible y
validada por el usuario.

`reportedRecommendations` es la unica propiedad canonica para recomendaciones,
indicaciones, instrucciones, cuidados o consejos escritos por el profesional,
incluidos encabezados en ingles como `Recommendations`, `Indications`,
`Instructions`, `Directions`, `Advice`, `Home care` y
`Discharge instructions`. El frontend no crea propiedades separadas ni traduce
el valor: muestra y devuelve literalmente el texto recibido.

| `documentType`      | Secciones permitidas ademas de campos comunes                        |
| ------------------- | -------------------------------------------------------------------- |
| `PRESCRIPTION`      | `diagnoses`, `medications`                                           |
| `MEDICAL_ORDER`     | `diagnoses`, `medicalOrders`                                         |
| `REFERRAL`          | `diagnoses`, `medications`, `diagnosticResults`, `referral`          |
| `VACCINATION_CARD`  | `vaccinations`                                                       |
| `CLINICAL_HISTORY`  | `diagnoses`, `clinicalHistory`, `diagnosticResults`                  |
| `DIAGNOSTIC_IMAGE`  | `diagnosticImages`                                                   |
| `LABORATORY_RESULT` | `laboratoryReport`, `laboratoryResults`                              |
| `OTHER`             | Ninguna seccion categorica; usar campos comunes y `additionalFields` |

Las demas secciones deben enviarse vacias u omitirse cuando sean opcionales. El
backend devuelve `400` si la extraccion mezcla categorias respecto de su propio
`documentType`, no porque este sea diferente de `finalCategory`.

Ejemplo importante: una extraccion `CLINICAL_HISTORY` no debe incluir
`medications`, aunque el usuario archive el documento con
`finalCategory: PRESCRIPTION`. Los medicamentos mencionados pueden permanecer
como texto dentro de `clinicalHistory.treatmentPlan`; cambiar la categoria de
archivo no transforma la extraccion.

Respuesta exitosa:

```http
200 OK
```

El estado sera `ACCEPTED`, aparecera `finalCategory`, se incluira
`validatedExtraction`, y `version` habra aumentado. Para conservar
compatibilidad, esta respuesta contiene el primer registro aceptado. Si la
carga tenia varios animales, consultar inmediatamente
`GET /medical-documents/{id}/related-documents` y usar esa lista como resultado
definitivo: cada elemento es el documento independiente de un animal.

Cuando la categoria final soporte consecutivo, la respuesta aceptada tambien
incluira `documentCode`, por ejemplo `F-57-01`. El valor no contiene el texto
visual `N°`; la interfaz puede renderizar `N° F-57-01`. Reciben codigo
`PRESCRIPTION` (`F`), `MEDICAL_ORDER` (`O`), `REFERRAL` (`R`),
`CLINICAL_HISTORY` (`H`), `DIAGNOSTIC_IMAGE` (`I`) y `LABORATORY_RESULT` (`L`).
`VACCINATION_CARD` y `OTHER` no reciben codigo y el frontend debe aceptar que
los tres campos sean omitidos.

Efectos backend de la aceptacion:

- Crea un registro aceptado independiente por cada animal, con su propio `id`,
  codigo, version, plazo y asignacion.
- Copia el archivo original a la carpeta final de cada animal y conserva una
  unica ubicacion en cada registro.
- Asigna el mismo `documentGroupId` a los registros originados en la carga.
- Elimina el archivo de ingreso y la salida temporal de AWS.
- Guarda `finalCategory`, el codigo cuando aplique, `validatedExtraction` y
  `assignments` en MongoDB.
- Conserva como auditoria las categorias detectadas.
- Conserva la extraccion validada bajo su `documentType` y descarta los demas
  payloads de trabajo no seleccionados.
- Aplica al agregado Animal solamente los diagnosticos asignados.
- Los demas datos siguen disponibles dentro de `validatedExtraction` para las
  pantallas medicas.

#### Configurar recordatorios de vacunación durante la revisión

En un `ACCEPT` con `finalCategory: "VACCINATION_CARD"`, cada próxima dosis
confirmada se envía en `validatedExtraction.vaccinations[].nextDoseDate`.
Si el tutor eligió avisos para esa vacuna, enviar además la propiedad
opcional `vaccinationReminders`. Usar los IDs de la asignación y de la
vacuna confirmada.

```json
{
  "vaccinationReminders": [
    {
      "animalId": "<UUID del animal>",
      "vaccinationId": "<id de la vacuna confirmada>",
      "daysBefore": [7, 1, 0],
      "enabled": true
    }
  ]
}
```

`daysBefore` recibe días enteros de antelación y `0` indica el día de la
dosis. Omitir la entrada si no se configuraron intervalos. Para guardar
intervalos se requiere una próxima dosis válida en formato `YYYY-MM-DD`.
El documento puede aceptarse sin esta configuración, incluso si la fecha
está ausente o sigue siendo ambigua. Cada animal recibe solo las opciones
que le corresponden.

El documento aceptado devuelve sus configuraciones en `vaccinationReminders`,
cada una con `animalId`, `vaccinationId`, `nextDoseDate`, `daysBefore` y
`enabled`. Mostrar la fecha arriba en el detalle. Si falta fecha, ocultar
el recuadro. Mostrar los intervalos como etiquetas de solo lectura cuando
exista configuración. En el detalle se puede cambiar el interruptor con
`PATCH /medical-documents/{documentId}/vaccination-reminders/{vaccinationId}`
enviando solo `{ "documentVersion": 2, "enabled": false }`. Usar la versión
vigente que devuelve el documento, refrescar ante `409` y usar el
documento devuelto para actualizar la vista. `404` indica que no existe
esa configuración para el carné actual.

#### Mostrar y abrir los avisos de vacunación

El backend revisa los intervalos cada minuto a partir de las 09:00 de
Colombia. Si se guarda un intervalo que corresponde al día de hoy después
de esa hora, el aviso puede llegar ese mismo día. Las fechas anteriores
se omiten. Una transferencia entrega los intervalos futuros al tutor
vigente y conserva los avisos ya publicados en la bandeja de su destinatario.

`GET /notifications` y `GET /notifications/{id}` incluyen el nuevo tipo
`ANIMAL_VACCINATION_REMINDER`. Usar `title` y `text` para la campanita y
seguir usando las rutas de leído existentes. Además de los campos comunes,
el aviso incluye `animalId` y `vaccinationReminder` con `documentId`,
`vaccinationId`, `nextDoseDate` y `daysBefore`. Al abrirlo, consultar
`GET /medical-documents/{documentId}` con la cuenta en sesión. Si el documento
ya no está disponible para esa cuenta, mostrar ese estado en la app.

FCM usa el mismo tipo en `data.type`, con `schemaVersion: "1"`,
`notificationId`, `animalId`, `documentId` y `vaccinationId`. En Android,
crear el canal `animal_vaccination` al inicializar las notificaciones.
Desde el push usar el mismo destino. El aviso de campanita se guarda aunque
el dispositivo no esté registrado o Firebase no pueda entregar el push.

#### Probar recordatorios en el ambiente de integración

1. Usar un Android y un iPhone de prueba con notificaciones permitidas.
   Iniciar sesión con la cuenta que tiene el animal y dejar las apps en
   segundo plano tras aceptar el carné en uno de los dispositivos.
2. Después de las 09:00 de Colombia, revisar y aceptar un carné con la
   fecha civil de hoy, `daysBefore: [0]` y `enabled: true`. Comprobar que
   la respuesta de revisión devuelve la misma fecha, vacuna e intervalo
   en `vaccinationReminders`.
3. Verificar un solo aviso en la campanita, la apertura del carné correcto
   desde la campanita y el push en cada dispositivo registrado. Probar
   también la apertura desde el push y marcar el aviso como leído.
4. Aceptar un segundo carné con la fecha de hoy y `enabled: false`. Verificar
   que permanezca sin aviso. Encender el interruptor con el PATCH del detalle
   y comprobar que genere un solo aviso durante ese día. Volver a abrir la
   bandeja para comprobar que se conserva una sola entrada por carné e intervalo.

Si falla, compartir plataforma, versión de app, hora de Colombia,
`documentId`, `notificationId` si existe y el paso, estado HTTP y mensaje
literal del backend. Indicar por separado si el aviso apareció en
`GET /notifications`, si llegó el push y si se abrió el carné correcto.
Omitir credenciales, tokens, enlaces firmados y datos clínicos.

### Paso 6B: rechazar

El rechazo se usa cuando el usuario decide no conservar el documento.

Popular el dropdown consultando el backend; no duplicar las etiquetas como una
lista local:

```http
GET /medical-documents/rejection-reasons
Authorization: Bearer <token>
```

Cada opcion contiene `code`, `label` y `requiresComment`.

```http
PUT /medical-documents/{documentId}/review
Content-Type: application/json
Authorization: Bearer <token>
```

```json
{
  "decision": "REJECT",
  "documentVersion": 1,
  "rejectionReason": "INCORRECT_INFORMATION"
}
```

Si la opcion es `OTHER`, enviar tambien un `rejectionComment` no vacio de hasta
500 caracteres.

No enviar `finalCategory`, `validatedExtraction` ni `assignments`.

Efectos:

- Estado final `REJECTED`.
- No se crean copias en las carpetas de los animales.
- Se elimina el archivo temporal y la salida de AWS.
- Se conserva el registro rechazado en MongoDB para auditoria.
- Se conservan `rejectionReason` y `rejectionComment` cuando corresponda.
- No aparece en `GET /animals/{animalId}/medical-documents`.
- No puede descargarse.

Cerrar la pantalla o presionar "atras" no equivale a rechazar. Si el usuario
confirma que desea descartar, el frontend debe enviar la decision `REJECT`.

Actualmente solo puede rechazarse un documento en `REVIEW_PENDING`. Si el
usuario abandona mientras sigue `ANALYZING`, conservar el ID, terminar el
polling al reanudar y entonces permitir el rechazo.

### Paso 6C: valorar el proceso aceptado

Despues de cada respuesta `ACCEPTED`, mostrar una mano arriba y una mano abajo.
La metrica es global y no queda asociada al usuario ni al documento.

```http
POST /medical-documents/ai-feedback
Content-Type: application/json
Authorization: Bearer <token>
```

```json
{ "value": "LIKE" }
```

Tambien se acepta `DISLIKE`. Cuando la respuesta sea `{ "registered": true }`,
deshabilitar ambas manos. No existe cambio ni retiro de la seleccion. En la
siguiente carga aceptada se muestran nuevamente sin seleccion.

No reintentar automaticamente este POST despues de una respuesta incierta: en
esta primera version el backend incrementa el contador por solicitud y no puede
deduplicar porque el voto no se relaciona con usuario ni documento.

Los totales globales se consultan mediante:

```http
GET /medical-documents/ai-feedback/summary
```

## Consulta estructurada despues de aceptar

### Todos los documentos aceptados del animal

```http
GET /animals/{animalId}/medical-documents
Authorization: Bearer <token>
```

### Documentos de una categoria

```http
GET /animals/{animalId}/medical-documents?category=PRESCRIPTION
Authorization: Bearer <token>
```

Para las nuevas vistas se usan los mismos endpoints:

```http
GET /animals/{animalId}/medical-documents?category=DIAGNOSTIC_IMAGE
GET /animals/{animalId}/medical-documents?category=LABORATORY_RESULT
```

La respuesta es `MedicalDocumentResponse[]`:

- Solo contiene documentos `ACCEPTED`.
- Esta ordenada del mas reciente al mas antiguo.
- El filtro usa `finalCategory`, no la categoria sugerida por la IA.
- Actualmente no tiene paginacion.

Para renderizar una tarjeta o detalle usar:

```ts
document.finalCategory; // titulo, seccion, filtro y carpeta
document.validatedExtraction.documentType; // contrato y catalogo de campos
document.validatedExtraction; // valores aprobados
```

No usar `extractionsByCategory` como fuente de verdad despues de aceptar y no
descargar el archivo para reconstruir la informacion. La descarga es opcional y
`validatedExtraction` ya contiene la informacion aprobada almacenada en
MongoDB.

No existe actualmente un endpoint para listar por animal los documentos
`ANALYZING` o `REVIEW_PENDING`. El frontend debe conservar los IDs de flujos en
curso si necesita reanudarlos.

## Reemplazo y eliminacion de documentos aceptados

### Campos de disponibilidad

Un documento aceptado expone:

```ts
acceptedAt?: string;
replacementDeadline?: string;
canReplace: boolean;
replacementOfDocumentId?: string;
documentGroupId: string;
```

Mostrar la accion "Volver a analizar" solo cuando `canReplace === true`. El
backend vuelve a validar la ventana de 48 horas; no calcular autorizacion solo
con el reloj del dispositivo. La fecha limite se conserva aunque se acepte un
reemplazo: reemplazar no abre otras 48 horas.

### Cargar los animales relacionados

Antes de mostrar la segunda pantalla, consultar:

```http
GET /medical-documents/{documentId}/related-documents
Authorization: Bearer <token>
```

La respuesta es una lista de documentos aceptados independientes que comparten
`documentGroupId`. Cada elemento tiene exactamente un `animalIds[0]`, su propio
`id`, `version`, `description`, archivo, lectura y plazo. El frontend debe
conservar el `id` y la `version` de cada fila; no debe asumir que todos usan los
valores del documento desde el que se abrio el modal.

Mostrar todos los animales devueltos y permitir seleccionar un subconjunto no
vacio. Un animal desmarcado conservara por completo su lectura anterior. Si un
elemento tiene `canReplace === false`, mostrarlo sin posibilidad de seleccion o
explicar que su ventana ya vencio.

### Crear y revisar un reemplazo

1. Subir el nuevo archivo como `multipart/form-data`:

```http
POST /medical-documents/{documentId}/replacement-analysis
Authorization: Bearer <token>
Content-Type: multipart/form-data

file=<binario>
documentVersion=<version del documento aceptado>
animalIds=["<animal-uuid-1>","<animal-uuid-2>"]
description=<nota nueva opcional>
```

`animalIds` contiene solo los animales seleccionados. En multipart puede
enviarse como arreglo JSON o como una lista separada por comas. `description`
puede omitirse; si se envia, sera la nueva descripcion exclusivamente para los
seleccionados. `documentVersion` corresponde al documento usado como ancla en
la URL.

La respuesta `202` es un documento candidato distinto. Guardar su `id` como
`candidateDocumentId`. El documento aceptado anterior permanece intacto.

2. Consultar el candidato con el polling normal:

```http
GET /medical-documents/{candidateDocumentId}
```

Esperar `REVIEW_PENDING` y mostrar su extraccion. No usar el endpoint normal
`/review` para candidatos.

3. Si el usuario confirma la nueva lectura:

Antes de confirmar, mostrar el selector de carpeta/tipo y enviar su valor como
`finalCategory`. No inferirlo de la respuesta de IA. Puede conservar la
categoria anterior o elegir otra; por ejemplo, mover una historia clinica a la
carpeta de formulas usando `PRESCRIPTION`.

```http
PUT /medical-documents/{documentId}/replacement-review
Content-Type: application/json

{
  "decision": "ACCEPT",
  "candidateDocumentId": "<uuid>",
  "documentVersion": 3,
  "candidateVersion": 1,
  "documentVersions": [
    { "documentId": "<documento-brownie>", "version": 3 },
    { "documentId": "<documento-otro-animal>", "version": 2 }
  ],
  "finalCategory": "PRESCRIPTION",
  "validatedExtraction": { "documentType": "PRESCRIPTION" },
  "assignments": [
    { "animalId": "<uuid>", "extractedItemIds": [] }
  ]
}
```

Enviar la categoria final elegida, la extraccion completa editada, exactamente
una asignacion y exactamente un elemento de `documentVersions` por cada animal
seleccionado. Cada `documentId` y `version` sale de la respuesta de
`related-documents`. `finalCategory` determina la carpeta y la clasificacion;
`validatedExtraction.documentType` determina como renderizar la lectura. No
tienen que coincidir y el frontend no debe transformar la extraccion al cambiar
la carpeta.

La respuesta es una lista con los documentos seleccionados ya actualizados.
Cada uno conserva su `id`, unico animal, `acceptedAt` y
`replacementDeadline`, pero contiene el nuevo archivo, descripcion, lectura y
`finalCategory`. Si la categoria no cambio, conserva `documentCode`; si cambio,
el backend devuelve un nuevo codigo de la categoria destino o ninguno cuando la
categoria no usa consecutivo. Reemplazar en memoria solamente esas tarjetas.
Volver a consultar la lista del animal si el estado local no contiene todos los
registros.

Si el usuario no acepta la nueva lectura:

```json
{
  "decision": "REJECT",
  "candidateDocumentId": "<uuid>",
  "documentVersion": 3,
  "candidateVersion": 1
}
```

La respuesta es una lista de los documentos aceptados seleccionados sin
cambios. Cerrar el modal y mantener sus tarjetas actuales o reemplazarlas por
esta respuesta equivalente. El candidato descartado no debe mostrarse como un
documento del animal.

Un reemplazo aceptado cambia archivo, descripcion, extraccion, categoria,
carpeta S3 y, cuando corresponda, codigo solo para los animales seleccionados.
Los desmarcados conservan exactamente su version anterior.

### Eliminar solo desde un animal

Desde la ficha de un animal llamar:

```http
DELETE /animals/{animalId}/medical-documents/{documentId}?documentVersion=3
Authorization: Bearer <token>
```

La respuesta correcta es `204 No Content`. Quitar la tarjeta solamente de ese
animal. El backend elimina el registro independiente y su objeto S3. Los
documentos de los demas animales que comparten `documentGroupId` permanecen.
No llamar este endpoint para otros animales salvo que el usuario lo solicite
expresamente desde cada ficha.

Un `409` indica version obsoleta, ventana vencida o reemplazo activo segun el
endpoint. Volver a consultar el documento antes de ofrecer un nuevo intento.

## Descarga del archivo original

```http
GET /medical-documents/{documentId}/download-url
Authorization: Bearer <token>
```

Solo funciona para documentos `ACCEPTED`.

```json
{
  "downloadUrl": "https://...",
  "expiresIn": 300
}
```

La URL privada vence en cinco minutos. Solicitar una nueva URL cada vez que el
usuario quiera abrir o descargar el documento. No persistirla como si fuera una
URL permanente.

## Politica de errores

Formato general esperado:

```json
{
  "statusCode": 409,
  "message": "The document was modified by another request",
  "path": "/medical-documents/.../review",
  "timestamp": "2026-08-08T00:00:00.000Z"
}
```

### Analisis `POST /medical-documents/analyze`

| Codigo | Accion frontend                                                          |
| ------ | ------------------------------------------------------------------------ |
| `400`  | Mostrar archivo vacio, firma invalida, MIME no soportado o IDs invalidos |
| `401`  | Renovar sesion o autenticar de nuevo                                     |
| `403`  | Alguno de los animales no pertenece al usuario; no continuar             |
| `404`  | Alguno de los animales ya no existe; refrescar seleccion                 |
| `413`  | Pedir un archivo menor de 10 MB                                          |
| `502`  | AWS/S3 no inicio el analisis; permitir reintento manual                  |

No hacer reintento automatico del POST por el riesgo de duplicados.

### Estado `GET /medical-documents/{id}`

| Codigo | Accion frontend                                                     |
| ------ | ------------------------------------------------------------------- |
| `401`  | Renovar sesion y reanudar con el mismo ID                           |
| `403`  | Detener: el documento no pertenece al usuario                       |
| `404`  | Detener: el documento no existe                                     |
| `5xx`  | Mantener el ID, usar backoff y ofrecer reintento sin volver a subir |

Un error de red durante polling no cambia por si mismo el estado del documento.
No convertirlo en `FAILED` local ni crear un nuevo documento.

### Revision `PUT /medical-documents/{id}/review`

| Codigo | Accion frontend                                                 |
| ------ | --------------------------------------------------------------- |
| `400`  | Revisar contrato, IDs, asignaciones o mezcla de categorias      |
| `401`  | Renovar sesion antes de repetir la misma decision               |
| `403`  | Detener: documento o animal de otro usuario                     |
| `404`  | Refrescar: documento o animal inexistente                       |
| `409`  | Hacer GET del documento y usar su estado/version actuales       |
| `502`  | Conservar formulario y permitir reintento; no asumir aceptacion |

Ante `409`, si el GET devuelve `ACCEPTED` o `REJECTED`, respetar el resultado ya
persistido. Si continua `REVIEW_PENDING`, actualizar `documentVersion` y pedir
confirmacion antes de reenviar cambios que podrian haber quedado obsoletos.

### Lista y descarga

- Lista: `400` para categoria invalida; `403/404` para acceso al animal.
- Descarga: `409` si no esta aceptado y `502` si S3 no puede firmar la URL.

### Reemplazo y eliminacion

- Inicio del reemplazo: tratar `400/401/403/404/413/502` igual que la carga
  inicial; `409` requiere refrescar el original y comprobar `canReplace`.
- Revision del reemplazo: conservar ambos IDs y el formulario ante errores;
  ante `409`, refrescar original y candidato antes de reintentar.
- Eliminacion por animal: ante `409`, refrescar la lista y no ocultar la
  tarjeta; ocultarla solamente despues del `204`.

## Estado frontend recomendado

Separar estado remoto, formulario y navegacion:

```ts
interface MedicalDocumentFlowState {
  documentId?: string;
  remoteDocument?: MedicalDocumentResponse;
  requestedCategory?: MedicalDocumentCategory;
  selectedFinalCategory?: MedicalDocumentCategory;
  draftExtraction?: MedicalDocumentExtraction;
  assignmentsByAnimalId: Record<string, string[]>;
  phase:
    | 'SELECTING'
    | 'UPLOADING'
    | 'ANALYZING'
    | 'REVIEWING'
    | 'SUBMITTING'
    | 'COMPLETED'
    | 'FAILED';
}
```

No mezclar `selectedFinalCategory` con `requestedCategory` ni sobrescribir
`primaryDetectedCategory` cuando el usuario cambie el selector.

Tampoco derivar la deteccion con una expresion como
`primaryDetectedCategory ?? requestedCategory`. La ausencia de
`primaryDetectedCategory` es informacion valida y debe conservarse para mostrar
el estado `UNCLASSIFIED`.

Persistencia local minima para reanudar:

```ts
interface PendingMedicalDocumentFlow {
  documentId: string;
  animalIds: string[];
  startedAt: string;
  entryCategory?: MedicalDocumentCategory;
}
```

Eliminar esta referencia local cuando la respuesta sea `ACCEPTED`, `REJECTED`
o cuando el usuario decida abandonar definitivamente un `FAILED`.

## Casos funcionales que deben probarse en frontend

1. Categoria solicitada coincide con una detectada.
2. Categoria solicitada no coincide y el usuario usa la sugerida.
3. Categoria solicitada no coincide y el usuario conserva la inicial.
4. Categoria solicitada aparece junto a categorias adicionales.
5. Carga general con una categoria.
6. Carga general con varias categorias.
7. Documento sin categoria confiable y captura manual.
8. Historia clinica con formula y vacunas, eligiendo una sola categoria final.
9. Un documento asociado a varios animales con asignaciones diferentes.
10. Un animal recibe una asignacion vacia pero conserva el documento asociado.
11. Correccion y eliminacion de items antes de aceptar.
12. Rechazo despues de terminar el analisis.
13. App en segundo plano y reanudacion del polling.
14. Error de red durante polling sin duplicar la carga.
15. Conflicto `409` durante la revision.
16. Consulta general de documentos aceptados.
17. Consulta filtrada por cada categoria.
18. Descarga con URL expirada y solicitud de una nueva.
19. Archivo mayor de 10 MB o con MIME/firma invalida.
20. Animal eliminado o perteneciente a otro usuario.
21. Imagen diagnostica aceptada con codigo `I-57-XX`, sin hallazgos generados.
22. Laboratorio aceptado con codigo `L-57-XX` y tabla persistida.
23. Laboratorio con `result` y `flag` separados, sin etiquetas clinicas
    calculadas.
24. Comentarios reportados permanecen en `laboratoryReport.reportedComments` y
    nunca aparecen como diagnosticos del animal.
25. Reemplazo rechazado conserva archivo, lectura y tarjeta anteriores.
26. Reemplazo aceptado actualiza solo los animales seleccionados; los
    desmarcados conservan archivo, lectura y descripcion anteriores.
27. Al vencer las 48 horas `canReplace` es falso y el backend rechaza el inicio.
28. Cada documento aceptado de una carga multiple tiene un unico animal, id,
    codigo, version y objeto S3, pero comparte `documentGroupId`.
29. Eliminar desde un animal elimina solo su registro y objeto S3; no modifica
    los documentos relacionados de los demas.
30. Una version obsoleta de cualquiera de los seleccionados impide aceptar el
    reemplazo completo y obliga a refrescar `related-documents`.
31. Al editar, cambiar `finalCategory` de `CLINICAL_HISTORY` a `PRESCRIPTION`
    mueve solo los animales seleccionados a la carpeta de formulas y devuelve
    un nuevo codigo `F-57-*`; los animales desmarcados conservan categoria,
    codigo y archivo anteriores.

## Restricciones actuales y decisiones pendientes

La IA que implemente el frontend debe conocer estas limitaciones para no inventar
endpoints o comportamientos:

- No hay endpoint de cancelacion durante `ANALYZING`.
- No hay endpoint para listar todos los analisis pendientes del usuario.
- No hay paginacion en la lista de documentos aceptados por animal.
- No hay idempotencia de carga controlada por el frontend.
- No se expone `failureReason` en la respuesta publica actual; `FAILED` se
  presenta con un mensaje generico.
- La aceptacion agrega automaticamente al agregado Animal solo los diagnosticos
  asignados. Medicamentos, vacunas, ordenes, remisiones, historias y resultados
  se consultan desde `validatedExtraction` del documento aceptado.
- La limpieza de objetos temporales es de mejor esfuerzo y reintentable desde el
  backend; el frontend no recibe ni administra rutas S3.

No resolver estas limitaciones en frontend mediante almacenamiento paralelo de
datos clinicos, interpretacion local del archivo o llamadas directas a AWS/S3.

## Criterio de finalizacion del frontend

El flujo esta completo cuando:

- Soporta entrada categorizada y carga general.
- Conserva el `documentId` desde el `202`.
- Implementa polling pausado/reanudable y sin solicitudes superpuestas.
- Distingue categoria solicitada, detectada y final.
- Permite revisar y corregir la extraccion de una sola categoria.
- Genera exactamente una asignacion por animal.
- Acepta o rechaza usando la ultima `version`.
- Renderiza posteriormente `validatedExtraction` desde MongoDB.
- Renderiza `diagnosticImages` y `laboratoryResults` sin reinterpretarlos.
- Usa la URL temporal solo para abrir o descargar el original.
- Maneja errores y conflictos sin duplicar documentos.
