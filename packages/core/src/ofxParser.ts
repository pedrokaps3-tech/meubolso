import type { RawTransaction } from './types';

// Extrai o valor de uma tag - funciona tanto com OFX 2.x (XML, com fechamento)
// quanto com OFX 1.x/SGML (sem fechamento; o valor vai até a próxima tag ou quebra de linha).
function extractField(block: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}>\\s*([^<\\r\\n]*)`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : null;
}

// OFX manda a data como AAAAMMDDHHMMSS[.mmm][gmt offset] - só os 8 primeiros
// dígitos (AAAAMMDD) importam pra nós.
function parseOfxDate(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 8);
  const year = digits.slice(0, 4);
  const month = digits.slice(4, 6);
  const day = digits.slice(6, 8);
  return `${year}-${month}-${day}`;
}

export function parseOfx(ofxText: string): RawTransaction[] {
  const blocks = ofxText.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  const transactions: RawTransaction[] = [];

  for (const block of blocks) {
    const amountRaw = extractField(block, 'TRNAMT');
    const dateRaw = extractField(block, 'DTPOSTED');
    if (!amountRaw || !dateRaw) continue;

    const amount = parseFloat(amountRaw);
    if (!Number.isFinite(amount)) continue;

    const description = extractField(block, 'NAME') ?? extractField(block, 'MEMO') ?? 'Sem descrição';
    const fitid = extractField(block, 'FITID');

    transactions.push({
      description,
      amount: Math.abs(amount),
      // O tipo (débito/crédito) vem do sinal do valor, não do TRNTYPE - é mais
      // confiável, já que TRNTYPE tem muitas variações (DEBIT, POS, XFER, FEE...)
      // mas o sinal do TRNAMT é sempre consistente.
      type: amount < 0 ? 'despesa' : 'receita',
      date: parseOfxDate(dateRaw),
      externalId: fitid ?? undefined,
    });
  }

  return transactions;
}
