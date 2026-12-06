import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../lib/store';
import { AuthProvider, useAuth } from '../lib/auth';
import { BusinessProvider, useBusiness } from '../lib/business';

function AppNavigation() {
  const { session, loading } = useAuth();
  if (loading) return <View style={{ flex: 1, backgroundColor: '#FBF7ED', justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Restoring your account" color="#105B56" /></View>;
  return <StoreProvider><BusinessProvider><Routes /></BusinessProvider></StoreProvider>;
}

function Routes() {
  const { session } = useAuth();
  const business = useBusiness();
  if (session && business.loading) return <View style={{ flex: 1, backgroundColor: '#FBF7ED', justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Loading your business" color="#105B56" /></View>;
  // New accounts go through onboarding (business details, then the co-creation chat) before the rest of the app.
  const onboarding = Boolean(session) && business.needsOnboarding;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FBF7ED' } }}>
    <Stack.Protected guard={!session}><Stack.Screen name="login" /></Stack.Protected>
    <Stack.Protected guard={Boolean(session) && !onboarding}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="account" />
      <Stack.Screen name="saved-priorities" />
      <Stack.Screen name="decisions-made" />
      <Stack.Screen name="task/[id]" />
      <Stack.Screen name="task/[id]/priorities" />
      <Stack.Screen name="task/[id]/decision" />
      <Stack.Screen name="decision/[id]" />
      <Stack.Screen name="decision/new" />
      <Stack.Screen name="decision/edit" />
      <Stack.Screen name="decision/compare" />
    </Stack.Protected>
    <Stack.Protected guard={Boolean(session)}>
      <Stack.Screen name="onboarding/index" />
      <Stack.Screen name="onboarding/chat" />
    </Stack.Protected>
  </Stack>;
}

export default function RootLayout() {
  return <SafeAreaProvider><AuthProvider><StatusBar style="dark" /><AppNavigation /></AuthProvider></SafeAreaProvider>;
}
