// Hash simples (FNV-1a) só para detectar duplicatas ao importar/lançar transações.
// Não precisa ser criptográfico - só deterministico e sem depender de módulos nativos,
// já que este pacote roda tanto no mobile (React Native) quanto na web.
export function dedupeHash(accountId: string, date: string, amount: number, description: string): string {
  const normalized = `${accountId}|${date}|${amount.toFixed(2)}|${description.trim().toLowerCase()}`;

  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}
