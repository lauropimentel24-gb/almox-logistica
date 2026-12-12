import React, { useCallback } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import type { IconName } from '../components/ui';
import { getSetting } from '../db/database';
import { dashboard } from '../db/repo';
import { colors, space } from '../theme';
import { fmtDayLabel } from '../utils/format';
import { useFocusData } from '../utils/hooks';

/**
 * Tela inicial do "modo fácil": uma tarefa por botão grande, com palavras do dia a dia.
 * Pensada para quem tem pouca familiaridade com celular ou enxerga com dificuldade.
 */
export default function HomeScreen() {
  const nav = useNavigation();
  const [d] = useFocusData(useCallback(() => ({ dash: dashboard(), name: getSetting('user_name', 'Almoxarife') }), []));
  const low = d.dash.lowStock.length;

  const tiles: { icon: IconName; label: string; hint: string; color: string; bg: string; badge?: number; go: () => void }[] = [
    { icon: 'arrow-down-circle', label: 'Chegou material', hint: 'Dar entrada', color: '#fff', bg: colors.ok, go: () => nav.navigate('Movement', { type: 'ENTRADA' }) },
    { icon: 'arrow-up-circle', label: 'Retirar material', hint: 'Dar saída', color: '#fff', bg: colors.danger, go: () => nav.navigate('Movement', { type: 'SAIDA' }) },
    { icon: 'scan', label: 'Ler código', hint: 'Usar a câmera', color: colors.ink, bg: colors.accent, go: () => nav.navigate('Scanner', { mode: 'lookup' }) },
    { icon: 'search', label: 'Procurar material', hint: 'Ver saldo e local', color: '#fff', bg: colors.primary, go: () => nav.navigate('Tabs', { screen: 'Materiais' } as never) },
    { icon: 'clipboard', label: 'Pedidos de material', hint: 'Requisições', color: '#fff', bg: colors.info, badge: d.dash.pendingRequisitions, go: () => nav.navigate('Requisitions') },
    { icon: 'calendar', label: 'Agenda de docas', hint: 'Caminhões do dia', color: '#fff', bg: '#5B4B8A', badge: d.dash.appointmentsToday.filter((a) => a.status === 'AGENDADO' || a.status === 'CHEGOU').length, go: () => nav.navigate('Tabs', { screen: 'Agenda' } as never) },
    { icon: 'checkbox', label: 'Contar estoque', hint: 'Inventário', color: '#fff', bg: '#7A5C2E', go: () => nav.navigate('Inventories') },
    { icon: 'speedometer', label: 'Resumo do dia', hint: 'Números do estoque', color: '#fff', bg: colors.primaryDark, go: () => nav.navigate('Painel') },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}>
      <Text style={{ fontSize: 17, color: colors.muted }}>{fmtDayLabel(new Date())}</Text>
      <Text style={{ fontSize: 30, fontWeight: '800', color: colors.ink, marginBottom: space(3) }}>Olá, {d.name}!</Text>

      {low > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => nav.navigate('Alerts')}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: 16, padding: space(4), marginBottom: space(4), borderWidth: 2, borderColor: colors.danger }}
        >
          <Ionicons name="warning" size={34} color={colors.danger} />
          <View style={{ flex: 1, marginLeft: space(3) }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.danger }}>
              {low} {low === 1 ? 'item precisa' : 'itens precisam'} de reposição
            </Text>
            <Text style={{ fontSize: 16, color: colors.ink, marginTop: 2 }}>Toque aqui para ver quais</Text>
          </View>
          <Ionicons name="chevron-forward" size={26} color={colors.danger} />
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {tiles.map((t) => (
          <Pressable
            key={t.label}
            accessibilityRole="button"
            accessibilityLabel={`${t.label}. ${t.hint}`}
            onPress={t.go}
            style={({ pressed }) => ({
              width: '48.5%',
              minHeight: 150,
              backgroundColor: t.bg,
              borderRadius: 20,
              padding: space(4),
              marginBottom: space(3),
              justifyContent: 'space-between',
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Ionicons name={t.icon} size={44} color={t.color} />
              {t.badge ? (
                <View style={{ backgroundColor: '#fff', borderRadius: 16, minWidth: 34, height: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: t.bg }}>{t.badge}</Text>
                </View>
              ) : null}
            </View>
            <View>
              <Text style={{ fontSize: 21, fontWeight: '800', color: t.color, lineHeight: 25 }}>{t.label}</Text>
              <Text style={{ fontSize: 15, color: t.color, opacity: 0.85, marginTop: 2 }}>{t.hint}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => nav.navigate('Tutorial')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fff',
          borderRadius: 16,
          borderWidth: 2,
          borderColor: colors.primary,
          padding: space(4),
          marginTop: space(2),
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons name="help-circle" size={30} color={colors.primary} />
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.primary, marginLeft: space(2) }}>Como usar o aplicativo</Text>
      </Pressable>
    </ScrollView>
  );
}
