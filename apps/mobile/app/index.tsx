import { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSQLiteContext } from 'expo-sqlite';
import { useAuth } from '../context/AuthContext';
import { ensureDefaultsForUser } from '../lib/seedDefaults';
import { listTransactions, type TransactionWithCategory } from '../lib/transactions';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export default function HomeScreen() {
  const db = useSQLiteContext();
  const { session, signOut } = useAuth();
  const router = useRouter();
  const [transactions, setTransactions] = useState<TransactionWithCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    await ensureDefaultsForUser(db, userId, email);
    const data = await listTransactions(db, userId);
    setTransactions(data);
    setLoading(false);
  }, [db, userId, email]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const total = transactions.reduce(
    (sum, t) => sum + (t.type === 'receita' ? t.amount : -t.amount),
    0
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>MeuBolso</Text>
          <Text style={styles.subtitle}>{email}</Text>
        </View>
        <Pressable onPress={signOut}>
          <Text style={styles.signOut}>Sair</Text>
        </Pressable>
      </View>

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Saldo (todas as transações)</Text>
        <Text style={[styles.balanceValue, { color: total >= 0 ? '#16a34a' : '#dc2626' }]}>
          {formatCurrency(total)}
        </Text>
      </View>

      <View style={styles.importRow}>
        <Pressable style={styles.importLink} onPress={() => router.push('/import-ofx')}>
          <Text style={styles.importLinkText}>Importar extrato (.ofx)</Text>
        </Pressable>
        <Pressable style={styles.importLink} onPress={() => router.push('/import-csv')}>
          <Text style={styles.importLinkText}>Importar extrato (.csv)</Text>
        </Pressable>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={transactions.length === 0 ? styles.emptyContainer : styles.listContent}
        refreshing={loading}
        onRefresh={load}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Nenhuma transação ainda. Toca no + para lançar a primeira.</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push({ pathname: '/transaction-form', params: { id: item.id } })}
          >
            <View style={[styles.categoryDot, { backgroundColor: item.categoryColor ?? '#9ca3af' }]} />
            <View style={styles.rowMain}>
              <Text style={styles.rowDescription}>{item.description}</Text>
              <Text style={styles.rowMeta}>
                {item.categoryName ?? 'Sem categoria'} • {formatDate(item.date)}
              </Text>
            </View>
            <Text style={[styles.rowAmount, { color: item.type === 'receita' ? '#16a34a' : '#dc2626' }]}>
              {item.type === 'despesa' ? '- ' : '+ '}
              {formatCurrency(item.amount)}
            </Text>
          </Pressable>
        )}
      />

      <Pressable style={styles.fab} onPress={() => router.push({ pathname: '/transaction-form', params: {} })}>
        <Text style={styles.fabText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    color: '#666',
  },
  signOut: {
    color: '#dc2626',
    fontWeight: '600',
  },
  balanceCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#f4f4f5',
  },
  balanceLabel: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  balanceValue: {
    fontSize: 26,
    fontWeight: '700',
  },
  importRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 16,
    gap: 16,
  },
  importLink: {},
  importLinkText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    textAlign: 'center',
    color: '#666',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  categoryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 12,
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
  fab: {
    position: 'absolute',
    right: 24,
    bottom: 32,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  fabText: {
    color: '#fff',
    fontSize: 28,
    lineHeight: 30,
  },
});
