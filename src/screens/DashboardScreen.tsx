import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Bar, Badge, Button, Card, Empty, ListItem, Muted, Row, Screen, Section, Stat } from '../components/ui';
import { dashboard, pendingSyncCount } from '../db/repo';
import { colors, space } from '../theme';
import { fmtDayLabel, fmtMoney, fmtQty, fmtTime } from '../utils/format';
import { useFocusData } from '../utils/hooks';
import { APPT_STATUS } from '../utils/labels';

export default function DashboardScreen() {
  const nav = useNavigation();
  const [data] = useFocusData(useCallback(() => ({ d: dashboard(), sync: pendingSyncCount() }), []));
  const { d, sync } = data;
  const maxOut = Math.max(1, ...d.outflowsLast7.map((x) => x.qty));
  const recv = d.appointmentsToday.filter((a) => a.type === 'RECEBIMENTO').length;
  const exp = d.appointmentsToday.length - recv;

  return (
    <Screen>
      <Muted>{fmtDayLabel(new Date())}</Muted>
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: colors.ink }}>Visão do almoxarifado</Text>
      </Row>

      <Row style={{ gap: space(2), marginBottom: space(3) }}>
        <Button title="Entrada" icon="arrow-down-circle" small style={{ flex: 1 }} onPress={() => nav.navigate('Movement', { type: 'ENTRADA' })} />
        <Button title="Saída" icon="arrow-up-circle" small variant="secondary" style={{ flex: 1 }} onPress={() => nav.navigate('Movement', { type: 'SAIDA' })} />
        <Button title="Ler" icon="scan" small variant="accent" style={{ flex: 1 }} onPress={() => nav.navigate('Scanner', { mode: 'lookup' })} />
      </Row>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
        <Stat label="Itens abaixo do mínimo" value={String(d.lowStock.length)} icon="warning" tone={d.lowStock.length ? 'danger' : 'ok'} onPress={() => nav.navigate('Alerts')} />
        <Stat label="Requisições pendentes" value={String(d.pendingRequisitions)} icon="clipboard" tone="accent" onPress={() => nav.navigate('Requisitions')} />
        <Stat label={`Agendamentos hoje (${recv} rec. / ${exp} exp.)`} value={String(d.appointmentsToday.length)} icon="calendar" tone="info" onPress={() => nav.navigate('Tabs', { screen: 'Agenda' } as never)} />
        <Stat label="Valor em estoque" value={fmtMoney(d.stockValue)} icon="cash" tone="primary" />
        <Stat label="SKUs ativos" value={String(d.skuCount)} icon="cube" tone="primary" onPress={() => nav.navigate('Tabs', { screen: 'Materiais' } as never)} />
        <Stat label="Acurácia do último inventário" value={d.lastAccuracy == null ? '—' : `${d.lastAccuracy.toFixed(0)}%`} icon="checkmark-done" tone="ok" onPress={() => nav.navigate('Inventories')} />
        <Stat label="Pontualidade nas docas (30 dias)" value={d.onTimeRate == null ? '—' : `${d.onTimeRate.toFixed(0)}%`} icon="time" tone="info" />
        <Stat label="Movimentações hoje" value={String(d.movementsToday.ENTRADA + d.movementsToday.SAIDA + d.movementsToday.TRANSFERENCIA + d.movementsToday.AJUSTE)} icon="swap-vertical" tone="primary" onPress={() => nav.navigate('History')} />
      </View>

      <Section title="Registros de saída por dia (7 dias)">
        <Card>
          <Row style={{ alignItems: 'flex-end', height: 110, gap: space(2) }}>
            {d.outflowsLast7.map((x, i) => (
              <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: colors.muted, marginBottom: 2 }}>{fmtQty(x.qty)}</Text>
                <View style={{ width: '70%', height: Math.max(3, (x.qty / maxOut) * 80), backgroundColor: i === 6 ? colors.accent : colors.primary, borderRadius: 4 }} />
                <Text style={{ fontSize: 13, color: colors.muted, marginTop: 4 }}>{x.day}</Text>
              </View>
            ))}
          </Row>
        </Card>
      </Section>

      <Section title="Tempo agendado nas docas hoje">
        <Card>
          {d.dockOccupancy.map(({ dock, usedMinutes, totalMinutes }) => {
            const pct = totalMinutes ? (usedMinutes / totalMinutes) * 100 : 0;
            return (
              <View key={dock.id} style={{ marginBottom: space(3) }}>
                <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontWeight: '600', color: colors.ink }}>{dock.name}</Text>
                  <Muted>{pct.toFixed(0)}% · {dock.open_time}–{dock.close_time}</Muted>
                </Row>
                <Bar value={usedMinutes} max={totalMinutes} color={pct > 85 ? colors.danger : pct > 60 ? colors.accent : colors.primary} />
              </View>
            );
          })}
        </Card>
      </Section>

      <Section title="Próximos na agenda" action={<Button title="Agenda" small variant="ghost" onPress={() => nav.navigate('Tabs', { screen: 'Agenda' } as never)} />}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {d.appointmentsToday.length === 0 && <Empty icon="calendar-outline" text="Nenhum agendamento hoje." />}
          {d.appointmentsToday.slice(0, 6).map((a) => (
            <ListItem
              key={a.id}
              icon={a.type === 'RECEBIMENTO' ? 'download-outline' : 'paper-plane-outline'}
              iconColor={a.type === 'RECEBIMENTO' ? colors.ok : colors.info}
              title={`${fmtTime(a.start_at)} · ${a.partner}`}
              subtitle={`${a.dock_name} · ${a.carrier ?? 'Transportadora não informada'}`}
              right={<Badge {...APPT_STATUS[a.status]} />}
              onPress={() => nav.navigate('AppointmentDetail', { id: a.id })}
            />
          ))}
        </Card>
      </Section>

      <Section title="Alertas de estoque" action={<Button title="Ver todos" small variant="ghost" onPress={() => nav.navigate('Alerts')} />}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {d.lowStock.length === 0 && <Empty icon="happy-outline" text="Nenhum item abaixo do mínimo." />}
          {d.lowStock.slice(0, 5).map((m) => (
            <ListItem
              key={m.id}
              icon={m.quantity <= 0 ? 'alert-circle' : 'warning-outline'}
              iconColor={m.quantity <= 0 ? colors.danger : '#B76E00'}
              title={m.name}
              subtitle={`${m.sku} · saldo ${fmtQty(m.quantity)} ${m.unit} · mín. ${fmtQty(m.min_stock)}`}
              onPress={() => nav.navigate('MaterialDetail', { id: m.id })}
            />
          ))}
        </Card>
      </Section>

      <Row style={{ marginTop: space(4), justifyContent: 'center' }}>
        <Ionicons name="cloud-offline-outline" size={14} color={colors.muted} />
        <Muted style={{ marginLeft: 6 }}>Somente neste aparelho · {sync} registro(s) na fila local</Muted>
      </Row>
    </Screen>
  );
}
