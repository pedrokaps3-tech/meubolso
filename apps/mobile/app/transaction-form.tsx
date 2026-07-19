import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import type { Category, TransactionType } from '@meubolso/core';
import { useAuth } from '../context/AuthContext';
import { ensureDefaultsForUser } from '../lib/seedDefaults';
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listCategories,
  updateTransaction,
} from '../lib/transactions';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function TransactionFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = typeof id === 'string' && id.length > 0;

  const db = useSQLiteContext();
  const { session } = useAuth();
  const router = useRouter();

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>('despesa');
  const [date, setDate] = useState(todayIso());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';

  useEffect(() => {
    async function load() {
      if (!userId) return;
      const { defaultAccountId } = await ensureDefaultsForUser(db, userId, email);
      setAccountId(defaultAccountId);

      const cats = await listCategories(db, userId);
      setCategories(cats);

      if (isEditing) {
        const existing = await getTransaction(db, id as string);
        if (existing) {
          setDescription(existing.description);
          setAmount(String(existing.amount));
          setType(existing.type);
          setDate(existing.date);
          setCategoryId(existing.categoryId);
        }
      } else if (cats.length > 0) {
        setCategoryId(cats[0].id);
      }

      setLoading(false);
    }
    load();
  }, [db, userId, email, id, isEditing]);

  async function handleSave() {
    setError(null);

    const trimmedDescription = description.trim();
    const parsedAmount = Number(amount.replace(',', '.'));
    const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date);

    if (!trimmedDescription) {
      setError('Digite uma descrição.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Digite um valor válido, maior que zero.');
      return;
    }
    if (!isValidDate) {
      setError('Digite a data no formato AAAA-MM-DD.');
      return;
    }
    if (!accountId || !userId) {
      setError('Não foi possível identificar a conta. Tenta novamente.');
      return;
    }

    setSaving(true);
    try {
      if (isEditing) {
        await updateTransaction(db, id as string, {
          description: trimmedDescription,
          amount: parsedAmount,
          type,
          date,
          categoryId,
        });
      } else {
        const { created } = await createTransaction(db, {
          userId,
          accountId,
          categoryId,
          description: trimmedDescription,
          amount: parsedAmount,
          type,
          date,
        });
        if (!created) {
          setError(
            'Essa transação parece duplicada (mesma data, valor e descrição) e não foi lançada de novo.'
          );
          setSaving(false);
          return;
        }
      }
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!isEditing) return;
    setSaving(true);
    await deleteTransaction(db, id as string);
    router.back();
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{isEditing ? 'Editar transação' : 'Nova transação'}</Text>

      <View style={styles.typeToggle}>
        <Pressable
          style={[styles.typeButton, type === 'despesa' && styles.typeButtonActiveDespesa]}
          onPress={() => setType('despesa')}
        >
          <Text style={[styles.typeButtonText, type === 'despesa' && styles.typeButtonTextActive]}>
            Despesa
          </Text>
        </Pressable>
        <Pressable
          style={[styles.typeButton, type === 'receita' && styles.typeButtonActiveReceita]}
          onPress={() => setType('receita')}
        >
          <Text style={[styles.typeButtonText, type === 'receita' && styles.typeButtonTextActive]}>
            Receita
          </Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Descrição</Text>
      <TextInput
        style={styles.input}
        placeholder="Ex: Supermercado"
        value={description}
        onChangeText={setDescription}
      />

      <Text style={styles.label}>Valor (R$)</Text>
      <TextInput
        style={styles.input}
        placeholder="0,00"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={setAmount}
      />

      <Text style={styles.label}>Data (AAAA-MM-DD)</Text>
      <TextInput style={styles.input} placeholder="2026-07-19" value={date} onChangeText={setDate} />

      <Text style={styles.label}>Categoria</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
        {categories.map((category) => (
          <Pressable
            key={category.id}
            style={[
              styles.categoryChip,
              { borderColor: category.color },
              categoryId === category.id && { backgroundColor: category.color },
            ]}
            onPress={() => setCategoryId(category.id)}
          >
            <Text
              style={[styles.categoryChipText, categoryId === category.id && styles.categoryChipTextActive]}
            >
              {category.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable style={styles.saveButton} onPress={handleSave} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Salvar</Text>}
      </Pressable>

      {isEditing && (
        <Pressable style={styles.deleteButton} onPress={handleDelete} disabled={saving}>
          <Text style={styles.deleteButtonText}>Excluir transação</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 24,
    paddingTop: 60,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 20,
  },
  typeToggle: {
    flexDirection: 'row',
    marginBottom: 20,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  typeButtonActiveDespesa: {
    backgroundColor: '#dc2626',
  },
  typeButtonActiveReceita: {
    backgroundColor: '#16a34a',
  },
  typeButtonText: {
    fontWeight: '600',
    color: '#374151',
  },
  typeButtonTextActive: {
    color: '#fff',
  },
  label: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
  },
  categoryRow: {
    marginBottom: 16,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    marginRight: 8,
  },
  categoryChipText: {
    fontWeight: '600',
    color: '#374151',
  },
  categoryChipTextActive: {
    color: '#fff',
  },
  error: {
    color: '#dc2626',
    marginBottom: 12,
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: '#16a34a',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  deleteButton: {
    marginTop: 12,
    padding: 14,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#dc2626',
    fontWeight: '600',
  },
});
