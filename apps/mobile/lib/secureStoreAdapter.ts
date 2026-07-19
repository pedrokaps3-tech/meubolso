import * as SecureStore from 'expo-secure-store';

// O Keychain do iOS historicamente rejeita valores acima de ~2048 bytes,
// e a sessão do Supabase (access token + refresh token) pode ultrapassar isso.
// Por exigência de segurança do projeto, os dados não podem ir para o AsyncStorage,
// então quebramos o valor em pedaços e guardamos cada um como uma chave separada no SecureStore.
const CHUNK_SIZE = 1800;

function chunkKey(key: string, index: number) {
  return `${key}_${index}`;
}

function countKey(key: string) {
  return `${key}_chunks`;
}

export const chunkedSecureStorage = {
  async getItem(key: string): Promise<string | null> {
    const countRaw = await SecureStore.getItemAsync(countKey(key));
    if (!countRaw) return null;

    const count = parseInt(countRaw, 10);
    if (!Number.isFinite(count) || count <= 0) return null;

    const chunks: string[] = [];
    for (let i = 0; i < count; i++) {
      const chunk = await SecureStore.getItemAsync(chunkKey(key, i));
      if (chunk === null) return null;
      chunks.push(chunk);
    }
    return chunks.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const previousCountRaw = await SecureStore.getItemAsync(countKey(key));
    const previousCount = previousCountRaw ? parseInt(previousCountRaw, 10) : 0;

    const newChunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      newChunks.push(value.slice(i, i + CHUNK_SIZE));
    }

    await Promise.all(newChunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk)));
    await SecureStore.setItemAsync(countKey(key), String(newChunks.length));

    if (previousCount > newChunks.length) {
      const removals: Promise<void>[] = [];
      for (let i = newChunks.length; i < previousCount; i++) {
        removals.push(SecureStore.deleteItemAsync(chunkKey(key, i)));
      }
      await Promise.all(removals);
    }
  },

  async removeItem(key: string): Promise<void> {
    const countRaw = await SecureStore.getItemAsync(countKey(key));
    const count = countRaw ? parseInt(countRaw, 10) : 0;

    const removals: Promise<void>[] = [];
    for (let i = 0; i < count; i++) {
      removals.push(SecureStore.deleteItemAsync(chunkKey(key, i)));
    }
    await Promise.all(removals);
    await SecureStore.deleteItemAsync(countKey(key));
  },
};
