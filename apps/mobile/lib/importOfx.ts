import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { OfxImporter, dedupeHash, type RawTransaction } from '@meubolso/core';
import { decodeOfxBase64 } from './encoding';
import { generateId } from './id';

export interface OfxPreviewItem extends RawTransaction {
  dedupeHash: string;
}

export interface OfxPreview {
  fileName: string;
  toImport: OfxPreviewItem[];
  duplicateCount: number;
}

export async function prepareOfxImport(
  db: SQLiteDatabase,
  accountId: string,
  fileUri: string,
  fileName: string
): Promise<OfxPreview> {
  const file = new File(fileUri);
  const base64Content = await file.base64();
  const decoded = decodeOfxBase64(base64Content);

  if (!/<OFX>/i.test(decoded)) {
    throw new Error('Esse arquivo não parece ser um OFX válido.');
  }

  const rawTransactions = OfxImporter.toRawTransactions(decoded);
  if (rawTransactions.length === 0) {
    throw new Error('Não encontrei nenhuma transação nesse arquivo.');
  }

  const toImport: OfxPreviewItem[] = [];
  let duplicateCount = 0;

  for (const raw of rawTransactions) {
    const hash = dedupeHash(accountId, raw.date, raw.amount, raw.description, raw.externalId);
    const existing = await db.getFirstAsync('SELECT id FROM transactions WHERE dedupe_hash = ?', [hash]);
    if (existing) {
      duplicateCount++;
    } else {
      toImport.push({ ...raw, dedupeHash: hash });
    }
  }

  return { fileName, toImport, duplicateCount };
}

export async function commitOfxImport(
  db: SQLiteDatabase,
  params: {
    userId: string;
    accountId: string;
    preview: OfxPreview;
  }
): Promise<void> {
  const now = new Date().toISOString();

  for (const item of params.preview.toImport) {
    await db.runAsync(
      `INSERT INTO transactions
        (id, user_id, account_id, category_id, description, amount, type, date, source, external_id, dedupe_hash, created_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'ofx', ?, ?, ?)`,
      [
        generateId(),
        params.userId,
        params.accountId,
        item.description,
        item.amount,
        item.type,
        item.date,
        item.externalId ?? null,
        item.dedupeHash,
        now,
      ]
    );
  }

  await db.runAsync(
    `INSERT INTO import_logs (id, user_id, account_id, file_name, format, imported_count, duplicate_count, created_at)
     VALUES (?, ?, ?, ?, 'ofx', ?, ?, ?)`,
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
