import type { RawTransaction, TransactionType } from './types';
import { parseOfx } from './ofxParser';

// Interface comum que qualquer fonte de lançamento de transações implementa.
// Hoje só existe ManualEntry; nas próximas fases, OfxImporter e CsvImporter
// vão implementar essa mesma interface, sem precisar mexer no resto do app.
export interface ImportSource<TInput> {
  sourceName: 'manual' | 'ofx' | 'csv';
  toRawTransactions(input: TInput): RawTransaction[];
}

export interface ManualEntryInput {
  description: string;
  amount: number;
  type: TransactionType;
  date: string;
}

export const ManualEntry: ImportSource<ManualEntryInput> = {
  sourceName: 'manual',
  toRawTransactions(input: ManualEntryInput): RawTransaction[] {
    return [
      {
        description: input.description,
        amount: input.amount,
        type: input.type,
        date: input.date,
      },
    ];
  },
};

export const OfxImporter: ImportSource<string> = {
  sourceName: 'ofx',
  toRawTransactions(ofxText: string): RawTransaction[] {
    return parseOfx(ofxText);
  },
};
