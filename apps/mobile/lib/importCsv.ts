import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { CsvImporter, dedupeHash, type CsvColumnMapping, type RawTransaction } from '@meubolso/core';
import { decodeBase64AsLatin1, reinterpretAsUtf8 } from './encoding';
import { generateId } from './id';

export async function readCsvFileForMapping(
  fileUri: string
): Promise<{ latin1Text: string; utf8Text: string }> {
  const file = new File(fileUri);
  const base64Content = await file.base64();
  const latin1Text = decodeBase64AsLatin1(base64Content);

  let utf8Text = latin1Text;
  try {
    utf8Text = reinterpretAsUtf8(latin1Text);
  } catch {
    // mantém a versão Latin-1 se os bytes não formarem UTF-8 válido
  }

  return { latin1Text, utf8Text };
}

export interface CsvPreviewItem extends RawTransaction {
  dedupeHash: string;
}

export interface CsvPreview {
  fileName: string;
  toImport: CsvPreviewItem[];
  duplicateCount: number;
}

export async function prepareCsvImport(
  db: SQLiteDatabase,
  accountId: string,
  csvText: string,
  mapping: CsvColumnMapping,
  fileName: string
): Promise<CsvPreview> {
  const rawTransactions = CsvImporter.toRawTransactions({ csvText, mapping });
  if (rawTransactions.length === 0) {
    throw new Error('Não encontrei nenhuma transação válida com esse mapeamento de colunas.');
  }

  const toImport: CsvPreviewItem[] = [];
  let duplicateCount = 0;

  for (const raw of rawTransactions) {
    const hash = dedupeHash(accountId, raw.date, raw.amount, raw.description);
    const existing = await db.getFirstAsync('SELECT id FROM transactions WHERE dedupe_hash = ?', [hash]);
    if (existing) {
      duplicateCount++;
    } else {
      toImport.push({ ...raw, dedupeHash: hash });
    }
  }

  return { fileName, toImport, duplicateCount };
}

export async function commitCsvImport(
  db: SQLiteDatabase,
  params: { userId: string; accountId: string; preview: CsvPreview }
): Promise<void> {
  const now = new Date().toISOString();

  for (const item of params.preview.toImport) {
    await db.runAsync(
      `INSERT INTO transactions
        (id, user_id, account_id, category_id, description, amount, type, date, source, external_id, dedupe_hash, created_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'csv', NULL, ?, ?)`,
      [
        generateId(),
        params.userId,
        params.accountId,
        item.description,
        item.amount,
        item.type,
        item.date,
        item.dedupeHash,
        now,
      ]
    );
  }

  await db.runAsync(
    `INSERT INTO import_logs (id, user_id, account_id, file_name, format, imported_count, duplicate_count, created_at)
     VALUES (?, ?, ?, ?, 'csv', ?, ?, ?)`,
    [
      generateId(),
      params.userId,
      params.accountId,
      params.preview.fileName,
      params.preview.toImport.length,
      params.preview.duplicateCount,
      now,
    ]
  );
}
