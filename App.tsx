import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { getSetting, migrate, openDb } from './src/db/database';
import { seedDatabase } from './src/db/seed';
import type { RootStackParamList, TabParamList } from './src/navigation/types';
import { colors } from './src/theme';

import DashboardScreen from './src/screens/DashboardScreen';
import HomeScreen from './src/screens/HomeScreen';
import TutorialScreen from './src/screens/TutorialScreen';
import MaterialsScreen from './src/screens/MaterialsScreen';
import MaterialDetailScreen from './src/screens/MaterialDetailScreen';
import MaterialFormScreen from './src/screens/MaterialFormScreen';
import MovementScreen from './src/screens/MovementScreen';
import ScannerScreen from './src/screens/ScannerScreen';
import AgendaScreen from './src/screens/AgendaScreen';
import { AppointmentDetailScreen, AppointmentFormScreen } from './src/screens/AppointmentScreens';
import { RequisitionDetailScreen, RequisitionFormScreen, RequisitionsScreen } from './src/screens/RequisitionsScreens';
import { InventoriesScreen, InventoryCountScreen } from './src/screens/InventoryScreens';
import { AlertsScreen, DocksScreen, HistoryScreen, LocationsScreen, MoreScreen } from './src/screens/MiscScreens';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();
const navRef = createNavigationContainerRef<RootStackParamList>();

const header = {
  headerStyle: { backgroundColor: colors.primary },
  headerTintColor: '#fff',
  headerTitleStyle: { fontWeight: '700' as const },
};

const TAB_ICONS: Record<keyof TabParamList, [React.ComponentProps<typeof Ionicons>['name'], React.ComponentProps<typeof Ionicons>['name']]> = {
  Inicio: ['home', 'home-outline'],
  Materiais: ['cube', 'cube-outline'],
  Escanear: ['scan', 'scan-outline'],
  Agenda: ['calendar', 'calendar-outline'],
  Mais: ['menu', 'menu-outline'],
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...header,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
        tabBarStyle: { height: 68, paddingTop: 6 },
        tabBarIcon: ({ focused, color, size }) => <Ionicons name={TAB_ICONS[route.name][focused ? 0 : 1]} size={size} color={color} />,
      })}
    >
      <Tab.Screen name="Inicio" component={HomeScreen} options={{ title: 'Almox', tabBarLabel: 'Início' }} />
      <Tab.Screen name="Materiais" component={MaterialsScreen} />
      <Tab.Screen
        name="Escanear"
        component={View}
        options={{
          tabBarIcon: () => (
            <View style={{ backgroundColor: colors.accent, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: -16, borderWidth: 4, borderColor: '#fff' }}>
              <Ionicons name="scan" size={24} color={colors.ink} />
            </View>
          ),
          tabBarLabel: 'Ler código',
        }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            navigation.getParent()?.navigate('Scanner', { mode: 'lookup' });
          },
        })}
      />
      <Tab.Screen name="Agenda" component={AgendaScreen} options={{ title: 'Agenda logística', tabBarLabel: 'Agenda' }} />
      <Tab.Screen name="Mais" component={MoreScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({ ready: false, error: null });
  useEffect(() => {
    openDb()
      .then(() => {
        migrate();
        seedDatabase(false);
        setState({ ready: true, error: null });
      })
      .catch((e: Error) => setState({ ready: false, error: e.message }));
  }, []);

  if (!state.ready)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        {state.error ? (
          <Text style={{ textAlign: 'center', color: colors.danger }}>Falha ao abrir o banco local: {state.error}</Text>
        ) : (
          <>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ marginTop: 12, color: colors.muted }}>Preparando o almoxarifado…</Text>
          </>
        )}
      </View>
    );

  return (
    <SafeAreaProvider>
      <NavigationContainer
        ref={navRef}
        onReady={() => {
          // primeiro uso: abre o tutorial
          if (getSetting('tutorial_done') !== '1') navRef.navigate('Tutorial');
        }}
        theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.primary } }}>
        <StatusBar style="light" />
        <Stack.Navigator screenOptions={header}>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Painel" component={DashboardScreen} options={{ title: 'Resumo do dia' }} />
          <Stack.Screen name="Tutorial" component={TutorialScreen} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
          <Stack.Screen name="MaterialDetail" component={MaterialDetailScreen} options={{ title: 'Material' }} />
          <Stack.Screen name="MaterialForm" component={MaterialFormScreen} options={{ title: 'Material' }} />
          <Stack.Screen name="Movement" component={MovementScreen} options={{ title: 'Movimentação' }} />
          <Stack.Screen name="Scanner" component={ScannerScreen} options={{ title: 'Ler código', presentation: 'fullScreenModal', headerStyle: { backgroundColor: '#000' } }} />
          <Stack.Screen name="Requisitions" component={RequisitionsScreen} options={{ title: 'Requisições' }} />
          <Stack.Screen name="RequisitionForm" component={RequisitionFormScreen} options={{ title: 'Nova requisição' }} />
          <Stack.Screen name="RequisitionDetail" component={RequisitionDetailScreen} options={{ title: 'Requisição' }} />
          <Stack.Screen name="AppointmentForm" component={AppointmentFormScreen} options={{ title: 'Agendamento' }} />
          <Stack.Screen name="AppointmentDetail" component={AppointmentDetailScreen} options={{ title: 'Agendamento' }} />
          <Stack.Screen name="Inventories" component={InventoriesScreen} options={{ title: 'Inventário' }} />
          <Stack.Screen name="InventoryCount" component={InventoryCountScreen} options={{ title: 'Contagem' }} />
          <Stack.Screen name="Alerts" component={AlertsScreen} options={{ title: 'Alertas de estoque' }} />
          <Stack.Screen name="History" component={HistoryScreen} options={{ title: 'Movimentações' }} />
          <Stack.Screen name="Locations" component={LocationsScreen} options={{ title: 'Endereços' }} />
          <Stack.Screen name="Docks" component={DocksScreen} options={{ title: 'Docas' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
