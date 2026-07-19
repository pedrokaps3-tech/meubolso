import type { RawTransaction } from './types';

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export interface CsvColumnMapping {
  dateColumnIndex: number;
  descriptionColumnIndex: number;
  amountColumnIndex: number;
}

function detectDelimiter(sampleLine: string): string {
  const semicolons = (sampleLine.match(/;/g) ?? []).length;
  const commas = (sampleLine.match(/,/g) ?? []).length;
  // Bancos e planilhas brasileiras costumam usar ; (já que , é separador decimal)
  return semicolons > commas ? ';' : ',';
}

// Parser CSV simples que respeita aspas (campos com o delimitador ou aspas dentro).
function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields.map((field) => field.trim());
}

export function parseCsvTable(csvText: string): CsvTable {
  const lines = csvText
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const delimiter = detectDelimiter(lines[0]);
  const headers = parseCsvLine(lines[0], delimiter);
  const rows = lines.slice(1).map((line) => parseCsvLine(line, delimiter));

  return { headers, rows };
}

// Aceita tanto "1.500,00" (padrão BR) quanto "1,500.00" (internacional) -
// o último separador (vírgula ou ponto) que aparece na string é tratado
// como decimal; o outro, se existir, é separador de milhar.
export function parseFlexibleAmount(raw: string): number {
  const trimmed = raw.trim().replace(/[^\d,.\-]/g, '');
  const lastComma = trimmed.lastIndexOf(',');
  const lastDot = trimmed.lastIndexOf('.');

  let normalized: string;
  if (lastComma > lastDot) {
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    normalized = trimmed.replace(/,/g, '');
  } else {
    normalized = trimmed.replace(',', '.');
  }

  return parseFloat(normalized);
}

// Aceita AAAA-MM-DD, AAAA/MM/DD ou o padrão brasileiro DD/MM/AAAA (e variantes com -).
export function parseFlexibleDate(raw: string): string {
  const trimmed = raw.trim();

  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  const brMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (brMatch) {
    const [, day, month, year] = brMatch;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  return trimmed;
}

export function csvTableToRawTransactions(table: CsvTable, mapping: CsvColumnMapping): RawTransaction[] {
  const transactions: RawTransaction[] = [];

  for (const row of table.rows) {
    const dateRaw = row[mapping.dateColumnIndex];
    const descriptionRaw = row[mapping.descriptionColumnIndex];
    const amountRaw = row[mapping.amountColumnIndex];

    if (!dateRaw || !amountRaw) continue;

    const amount = parseFlexibleAmount(amountRaw);
    if (!Number.isFinite(amount) || amount === 0) continue;

    transactions.push({
      description: descriptionRaw?.trim() || 'Sem descrição',
      amount: Math.abs(amount),
      type: amount < 0 ? 'despesa' : 'receita',
      date: parseFlexibleDate(dateRaw),
    });
  }

  return transactions;
}
