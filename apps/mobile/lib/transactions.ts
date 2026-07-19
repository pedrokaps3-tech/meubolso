import type { SQLiteDatabase } from 'expo-sqlite';
import { dedupeHash, ManualEntry, type Category, type TransactionType } from '@meubolso/core';
import { generateId } from './id';

export interface TransactionWithCategory {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
  categoryName: string | null;
  categoryColor: string | null;
}

interface TransactionRow {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
  categoryName: string | null;
  categoryColor: string | null;
}

function mapRow(row: TransactionRow): TransactionWithCategory {
  return {
    id: row.id,
    userId: row.user_id,
    accountId: row.account_id,
    categoryId: row.category_id,
    description: row.description,
    amount: row.amount,
    type: row.type,
    date: row.date,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
  };
}

export async function listTransactions(
  db: SQLiteDatabase,
  userId: string
): Promise<TransactionWithCategory[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT t.id, t.user_id, t.account_id, t.category_id, t.description, t.amount, t.type, t.date,
            c.name as categoryName, c.color as categoryColor
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ?
     ORDER BY t.date DESC, t.created_at DESC`,
    [userId]
  );
  return rows.map(mapRow);
}

export async function getTransaction(
  db: SQLiteDatabase,
  id: string
): Promise<TransactionWithCategory | null> {
  const row = await db.getFirstAsync<TransactionRow>(
    `SELECT t.id, t.user_id, t.account_id, t.category_id, t.description, t.amount, t.type, t.date,
            c.name as categoryName, c.color as categoryColor
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.id = ?`,
    [id]
  );
  return row ? mapRow(row) : null;
}

export async function listCategories(db: SQLiteDatabase, userId: string): Promise<Category[]> {
  const rows = await db.getAllAsync<{
    id: string;
    user_id: string;
    name: string;
    color: string;
    icon: string | null;
    is_default: number;
  }>('SELECT * FROM categories WHERE user_id = ? ORDER BY name ASC', [userId]);

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    isDefault: row.is_default === 1,
  }));
}

export async function createTransaction(
  db: SQLiteDatabase,
  params: {
    userId: string;
    accountId: string;
    categoryId: string | null;
    description: string;
    amount: number;
    type: TransactionType;
    date: string;
  }
): Promise<{ created: boolean }> {
  const [raw] = ManualEntry.toRawTransactions({
    description: params.description,
    amount: params.amount,
    type: params.type,
    date: params.date,
  });

  const hash = dedupeHash(params.accountId, raw.date, raw.amount, raw.description);

  const existing = await db.getFirstAsync('SELECT id FROM transactions WHERE dedupe_hash = ?', [hash]);
  if (existing) {
    return { created: false };
  }

  await db.runAsync(
    `INSERT INTO transactions
      (id, user_id, account_id, category_id, description, amount, type, date, source, external_id, dedupe_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?, ?)`,
    [
      generateId(),
      params.userId,
      params.accountId,
      params.categoryId,
      raw.description,
      raw.amount,
      raw.type,
      raw.date,
      hash,
      new Date().toISOString(),
    ]
  );

  return { created: true };
}

export async function updateTransaction(
  db: SQLiteDatabase,
  id: string,
  params: {
    description: string;
    amount: number;
    type: TransactionType;
    date: string;
    categoryId: string | null;
  }
): Promise<void> {
  await db.runAsync(
    'UPDATE transactions SET description = ?, amount = ?, type = ?, date = ?, category_id = ? WHERE id = ?',
    [params.description, params.amount, params.type, params.date, params.categoryId, id]
  );
}

export async function deleteTransaction(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
}
