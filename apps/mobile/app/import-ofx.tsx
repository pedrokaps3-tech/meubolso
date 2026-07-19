import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useAuth } from '../context/AuthContext';
import { ensureDefaultsForUser } from '../lib/seedDefaults';
import { prepareOfxImport, commitOfxImport, type OfxPreview } from '../lib/importOfx';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

function pluralSummary(preview: OfxPreview) {
  const n = preview.toImport.length;
  let text = `${n} transaç${n === 1 ? 'ão' : 'ões'} ser${n === 1 ? 'á' : 'ão'} adicionada${n === 1 ? '' : 's'}`;
  if (preview.duplicateCount > 0) {
    const d = preview.duplicateCount;
    text += `, ${d} duplicada${d === 1 ? '' : 's'} ${d === 1 ? 'foi' : 'foram'} ignorada${d === 1 ? '' : 's'}`;
  }
  return `${text}.`;
}

export default function ImportOfxScreen() {
  const db = useSQLiteContext();
  const { session } = useAuth();
  const router = useRouter();

  const [preview, setPreview] = useState<OfxPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';

  async function handlePickFile() {
    setError(null);
    setPreview(null);

    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) {
      return;
    }

    const asset = result.assets[0];
    setLoading(true);
    try {
      if (!userId) throw new Error('Sessão inválida.');
      const { defaultAccountId } = await ensureDefaultsForUser(db, userId, email);
      const nextPreview = await prepareOfxImport(db, defaultAccountId, asset.uri, asset.name);
      setPreview(nextPreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler esse arquivo.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!preview || !userId) return;
    setSaving(true);
    setError(null);
    try {
      const { defaultAccountId } = await ensureDefaultsForUser(db, userId, email);
      await commitOfxImport(db, { userId, accountId: defaultAccountId, preview });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a importação.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Importar extrato OFX</Text>

      {!preview && (
        <Pressable style={styles.pickButton} onPress={handlePickFile} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.pickButtonText}>Escolher arquivo .ofx</Text>
          )}
        </Pressable>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {preview && (
        <>
          <Text style={styles.summary}>{pluralSummary(preview)}</Text>

          <FlatList
            data={preview.toImport}
            keyExtractor={(_, index) => String(index)}
            style={styles.list}
            ListEmptyComponent={<Text style={styles.emptyText}>Nada novo pra importar nesse arquivo.</Text>}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowDescription}>{item.description}</Text>
                  <Text style={styles.rowMeta}>{formatDate(item.date)}</Text>
                </View>
                <Text
                  style={[styles.rowAmount, { color: item.type === 'receita' ? '#16a34a' : '#dc2626' }]}
                >
                  {item.type === 'despesa' ? '- ' : '+ '}
                  {formatCurrency(item.amount)}
                </Text>
              </View>
            )}
          />

          {preview.toImport.length > 0 && (
            <Pressable style={styles.confirmButton} onPress={handleConfirm} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.confirmButtonText}>Confirmar importação</Text>
              )}
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 24,
    paddingTop: 60,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 20,
  },
  pickButton: {
    backgroundColor: '#16a34a',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
  },
  pickButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  error: {
    color: '#dc2626',
    marginTop: 12,
    textAlign: 'center',
  },
  summary: {
    fontSize: 15,
    marginBottom: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#666',
    marginTop: 24,
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  rowMain: {
    flex: 1,
  },
  rowDescription: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
    color: '#888',
    marginTop: 2,
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  confirmButton: {
    backgroundColor: '#16a34a',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
