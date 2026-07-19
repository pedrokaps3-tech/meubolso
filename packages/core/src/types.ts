export type AccountType = 'corrente' | 'poupanca' | 'cartao_credito' | 'investimento' | 'outro';
export type TransactionType = 'receita' | 'despesa';
export type ImportFormat = 'manual' | 'ofx' | 'csv';

export interface Account {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  institution: string | null;
  createdAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
  icon: string | null;
  isDefault: boolean;
}

export interface Transaction {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
  source: ImportFormat;
  externalId: string | null;
  dedupeHash: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  userId: string;
  categoryId: string;
  monthlyLimit: number;
  month: string;
}

export interface ImportLog {
  id: string;
  userId: string;
  accountId: string;
  fileName: string;
  format: ImportFormat;
  importedCount: number;
  duplicateCount: number;
  createdAt: string;
}

export interface RawTransaction {
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
  externalId?: string | null;
}
