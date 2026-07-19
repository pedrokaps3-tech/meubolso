import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { migrateDbIfNeeded } from '../lib/db';

function RootNavigator() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
      </Stack.Protected>

      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" />
        <Stack.Screen name="transaction-form" options={{ presentation: 'modal' }} />
        <Stack.Screen name="import-ofx" options={{ presentation: 'modal' }} />
        <Stack.Screen name="import-csv" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="meubolso.db" onInit={migrateDbIfNeeded}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SQLiteProvider>
  );
}
