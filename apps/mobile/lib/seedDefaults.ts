import type { SQLiteDatabase } from 'expo-sqlite';
import { generateId } from './id';

const DEFAULT_CATEGORIES = [
  { name: 'Alimentação', color: '#f97316' },
  { name: 'Transporte', color: '#3b82f6' },
  { name: 'Moradia', color: '#8b5cf6' },
  { name: 'Saúde', color: '#ef4444' },
  { name: 'Assinaturas', color: '#06b6d4' },
  { name: 'Lazer', color: '#ec4899' },
  { name: 'Educação', color: '#84cc16' },
  { name: 'Outros', color: '#6b7280' },
];

// Garante que todo usuário logado tenha ao menos uma conta e as categorias
// padrão antes de usar o CRUD de transações. Roda uma vez por usuário
// (idempotente: não duplica nada se já existir).
export async function ensureDefaultsForUser(
  db: SQLiteDatabase,
  userId: string,
  email: string
): Promise<{ defaultAccountId: string }> {
  await db.runAsync(
    'INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)',
    [userId, email, new Date().toISOString()]
  );

  const existingCategory = await db.getFirstAsync(
    'SELECT id FROM categories WHERE user_id = ? LIMIT 1',
    [userId]
  );

  if (!existingCategory) {
    for (const category of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT INTO categories (id, user_id, name, color, icon, is_default) VALUES (?, ?, ?, ?, NULL, 1)',
        [generateId(), userId, category.name, category.color]
      );
    }
  }

  const existingAccount = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM accounts WHERE user_id = ? ORDER BY created_at ASC LIMIT 1',
    [userId]
  );

  if (existingAccount) {
    return { defaultAccountId: existingAccount.id };
  }

  const newAccountId = generateId();
  await db.runAsync(
    'INSERT INTO accounts (id, user_id, name, type, institution, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
    [newAccountId, userId, 'Carteira', 'outro', new Date().toISOString()]
  );

  return { defaultAccountId: newAccountId };
}
