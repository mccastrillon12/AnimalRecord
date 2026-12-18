import { stream } from 'exceljs';
import { Writable } from 'node:stream';
import { weightInPounds } from '../domain/animal-weight-measurement';

const rowsPerSheet = 1_048_575;
const headers = ['Fecha', 'Peso (kg)', 'Peso (lb)', 'Variación (kg)', 'Origen'];
const sourceNames = {
  INITIAL: 'Creación',
  MANUAL: 'Manual',
  CLINICAL_HISTORY: 'Historia clínica',
  DEWORMING: 'Desparasitación',
} as const;

type ExportedWeight = {
  date: string;
  weightKg: number;
  deltaKg: number | null;
  source: keyof typeof sourceNames;
};

export async function weightHistoryXlsx(
  records: AsyncIterable<ExportedWeight>,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const output = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(chunk);
      callback();
    },
  });
  const workbook = new stream.xlsx.WorkbookWriter({ stream: output });
  let sheetNumber = 1;
  let count = 0;
  let sheet = workbook.addWorksheet('Historial de peso');
  sheet.addRow(headers).commit();

  try {
    for await (const record of records) {
      if (count === rowsPerSheet) {
        sheet.commit();
        sheet = workbook.addWorksheet(`Historial de peso ${++sheetNumber}`);
        sheet.addRow(headers).commit();
        count = 0;
      }
      sheet
        .addRow([
          record.date,
          record.weightKg,
          weightInPounds(record.weightKg),
          record.deltaKg,
          sourceNames[record.source],
        ])
        .commit();
      count += 1;
    }
    sheet.commit();
    await workbook.commit();
    return Buffer.concat(chunks);
  } finally {
    output.destroy();
  }
}
