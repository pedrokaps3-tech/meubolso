import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList, ActivityIndicator, ScrollView } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { parseCsvTable } from '@meubolso/core';
import { useAuth } from '../context/AuthContext';
import { ensureDefaultsForUser } from '../lib/seedDefaults';
import { readCsvFileForMapping, prepareCsvImport, commitCsvImport, type CsvPreview } from '../lib/importCsv';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

type Step = 'pick' | 'map' | 'review';

export default function ImportCsvScreen() {
  const db = useSQLiteContext();
  const { session } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>('pick');
  const [fileName, setFileName] = useState('');
  const [latin1Text, setLatin1Text] = useState('');
  const [utf8Text, setUtf8Text] = useState('');
  const [useUtf8, setUseUtf8] = useState(false);

  const [dateCol, setDateCol] = useState<number | null>(null);
  const [descCol, setDescCol] = useState<number | null>(null);
  const [amountCol, setAmountCol] = useState<number | null>(null);

  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';

  const activeText = useUtf8 ? utf8Text : latin1Text;
  const table = useMemo(() => parseCsvTable(activeText), [activeText]);

  async function handlePickFile() {
    setError(null);
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setLoading(true);
    try {
      const { latin1Text: l1, utf8Text: u8 } = await readCsvFileForMapping(asset.uri);
      setFileName(asset.name);
      setLatin1Text(l1);
      setUtf8Text(u8);
      setUseUtf8(false);
      setDateCol(null);
      setDescCol(null);
      setAmountCol(null);
      setStep('map');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler esse arquivo.');
    } finally {
      setLoading(false);
    }
  }

  async function handleContinueToReview() {
    if (dateCol === null || descCol === null || amountCol === null || !userId) return;
    setError(null);
    setLoading(true);
    try {
      const { defaultAccountId } = await ensureDefaultsForUser(db, userId, email);
      const nextPreview = await prepareCsvImport(
        db,
        defaultAccountId,
        activeText,
        { dateColumnIndex: dateCol, descriptionColumnIndex: descCol, amountColumnIndex: amountCol },
        fileName
      );
      setPreview(nextPreview);
      setStep('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível processar esse arquivo.');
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
      await commitCsvImport(db, { userId, accountId: defaultAccountId, preview });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a importação.');
    } finally {
      setSaving(false);
    }
  }

  if (step === 'pick') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Importar extrato CSV</Text>
        <Pressable style={styles.primaryButton} onPress={handlePickFile} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>Escolher arquivo .csv</Text>
          )}
        </Pressable>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
    );
  }

  if (step === 'map') {
    const sampleRow = table.rows[0] ?? [];
    const canContinue = dateCol !== null && descCol !== null && amountCol !== null;

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Qual coluna é qual?</Text>

        <Pressable style={styles.encodingToggle} onPress={() => setUseUtf8((prev) => !prev)}>
          <Text style={styles.encodingToggleText}>
            Os acentos abaixo estão certos? Se não, toca aqui pra trocar a codificação (atualmente:{' '}
            {useUtf8 ? 'UTF-8' : 'Latin-1'}).
          </Text>
        </Pressable>

        <ColumnPicker label="Data" headers={table.headers} sampleRow={sampleRow} selected={dateCol} onSelect={setDateCol} />
        <ColumnPicker
          label="Descrição"
          headers={table.headers}
          sampleRow={sampleRow}
          selected={descCol}
          onSelect={setDescCol}
        />
        <ColumnPicker
          label="Valor"
          headers={table.headers}
          sampleRow={sampleRow}
          selected={amountCol}
          onSelect={setAmountCol}
        />

        <Text style={styles.hint}>
          O valor deve vir negativo para despesas e positivo para receitas, igual no extrato do banco.
        </Text>

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[styles.primaryButton, !canContinue && styles.buttonDisabled]}
          onPress={handleContinueToReview}
          disabled={!canContinue || loading}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Continuar</Text>}
        </Pressable>
      </ScrollView>
    );
  }

  if (!preview) return null;

  const n = preview.toImport.length;
  const d = preview.duplicateCount;
  const summary = `${n} transaç${n === 1 ? 'ão' : 'ões'} ser${n === 1 ? 'á' : 'ão'} adicionada${n === 1 ? '' : 's'}${
    d > 0 ? `, ${d} duplicada${d === 1 ? '' : 's'} ${d === 1 ? 'foi' : 'foram'} ignorada${d === 1 ? '' : 's'}` : ''
  }.`;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Confirmar importação</Text>
      <Text style={styles.summary}>{summary}</Text>

      <FlatList
        data={preview.toImport}
        keyExtractor={(_, index) => String(index)}
        style={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowMain}>
              <Text style={styles.rowDescription}>{item.description}</Text>
              <Text style={styles.rowMeta}>{formatDate(item.date)}</Text>
            </View>
            <Text style={[styles.rowAmount, { color: item.type === 'receita' ? '#16a34a' : '#dc2626' }]}>
              {item.type === 'despesa' ? '- ' : '+ '}
              {formatCurrency(item.amount)}
            </Text>
          </View>
        )}
      />

      {error && <Text style={styles.error}>{error}</Text>}

      {preview.toImport.length > 0 && (
        <Pressable style={styles.primaryButton} onPress={handleConfirm} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Confirmar importação</Text>}
        </Pressable>
      )}
    </View>
  );
}

function ColumnPicker({
  label,
  headers,
  sampleRow,
  selected,
  onSelect,
}: {
  label: string;
  headers: string[];
  sampleRow: string[];
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  return (
    <View style={styles.pickerBlock}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {headers.map((header, index) => (
          <Pressable
            key={index}
            style={[styles.chip, selected === index && styles.chipActive]}
            onPress={() => onSelect(index)}
          >
            <Text style={[styles.chipText, selected === index && styles.chipTextActive]}>
              {header || `Coluna ${index + 1}`}
            </Text>
            <Text style={[styles.chipSample, selected === index && styles.chipTextActive]}>
              {sampleRow[index] ?? ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 24, paddingTop: 60 },
  content: { paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 20 },
  primaryButton: { backgroundColor: '#16a34a', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 12 },
  buttonDisabled: { opacity: 0.5 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#dc2626', marginTop: 12, textAlign: 'center' },
  encodingToggle: { backgroundColor: '#f4f4f5', borderRadius: 8, padding: 12, marginBottom: 20 },
  encodingToggleText: { fontSize: 13, color: '#374151' },
  pickerBlock: { marginBottom: 20 },
  pickerLabel: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    marginRight: 8,
    minWidth: 100,
  },
  chipActive: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  chipText: { fontWeight: '600', color: '#374151' },
  chipSample: { fontSize: 12, color: '#888', marginTop: 2 },
  chipTextActive: { color: '#fff' },
  hint: { fontSize: 13, color: '#666', marginBottom: 8 },
  summary: { fontSize: 15, marginBottom: 12 },
  list: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  rowMain: { flex: 1 },
  rowDescription: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 13, color: '#888', marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700' },
});
