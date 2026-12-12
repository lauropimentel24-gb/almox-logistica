import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Chips, Empty, Muted, Row, styles as ui } from '../components/ui';
import { listAppointments, listDocks } from '../db/repo';
import type { AppointmentType } from '../db/types';
import { colors, space } from '../theme';
import { addDays, DIAS, fmtDayLabel, fmtMonth, fmtTime, sameDay, startOfDay } from '../utils/format';
import { useFocusData } from '../utils/hooks';
import { APPT_STATUS } from '../utils/labels';

type View_ = 'dia' | 'mes';

export default function AgendaScreen() {
  const nav = useNavigation();
  const [selected, setSelected] = useState(startOfDay(new Date()));
  const [mode, setMode] = useState<View_>('dia');
  const [type, setType] = useState<AppointmentType | 'TODOS'>('TODOS');

  const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const gridStart = addDays(monthStart, -monthStart.getDay());

  const [data] = useFocusData(useCallback(() => {
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const start = addDays(first, -first.getDay());
    const monthAppts = listAppointments(start.toISOString(), addDays(start, 42).toISOString()).filter(
      (a) => a.status !== 'CANCELADO' && (type === 'TODOS' || a.type === type),
    );
    return { monthAppts, docks: listDocks() };
  }, [selected, type]));

  const dayAppts = data.monthAppts.filter((a) => sameDay(new Date(a.start_at), selected));
  const weekStart = addDays(selected, -selected.getDay());

  return (
    <View style={ui.screen}>
      <View style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: space(2) }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: space(4), paddingTop: space(3) }}>
          <Pressable hitSlop={10} onPress={() => setSelected(mode === 'mes' ? new Date(selected.getFullYear(), selected.getMonth() - 1, 1) : addDays(selected, -7))}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          <Pressable onPress={() => setSelected(startOfDay(new Date()))}>
            <Text style={{ fontWeight: '800', fontSize: 19, color: colors.ink }}>{fmtMonth(selected)}</Text>
            <Text style={{ color: colors.primary, fontSize: 14, textAlign: 'center' }}>Hoje</Text>
          </Pressable>
          <Pressable hitSlop={10} onPress={() => setSelected(mode === 'mes' ? new Date(selected.getFullYear(), selected.getMonth() + 1, 1) : addDays(selected, 7))}>
            <Ionicons name="chevron-forward" size={24} color={colors.ink} />
          </Pressable>
        </Row>

        {mode === 'dia' ? (
          <Row style={{ paddingHorizontal: space(2), marginTop: space(2) }}>
            {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => {
              const count = data.monthAppts.filter((a) => sameDay(new Date(a.start_at), d)).length;
              const active = sameDay(d, selected);
              const today = sameDay(d, new Date());
              return (
                <Pressable key={d.toISOString()} onPress={() => setSelected(d)} style={{ flex: 1, alignItems: 'center', paddingVertical: space(2), borderRadius: 10, backgroundColor: active ? colors.primary : 'transparent' }}>
                  <Text style={{ fontSize: 13, color: active ? '#fff' : colors.muted }}>{DIAS[d.getDay()]}</Text>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: active ? '#fff' : today ? colors.primary : colors.ink }}>{d.getDate()}</Text>
                  <View style={{ height: 6, flexDirection: 'row', gap: 2, marginTop: 2 }}>
                    {Array.from({ length: Math.min(count, 4) }).map((_, k) => (
                      <View key={k} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: active ? colors.accent : colors.primary }} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </Row>
        ) : (
          <View style={{ paddingHorizontal: space(2), marginTop: space(2) }}>
            <Row>
              {DIAS.map((d) => (
                <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 13, color: colors.muted }}>
                  {d}
                </Text>
              ))}
            </Row>
            {Array.from({ length: 6 }, (_, w) => (
              <Row key={w}>
                {Array.from({ length: 7 }, (_, i) => {
                  const d = addDays(gridStart, w * 7 + i);
                  const inMonth = d.getMonth() === selected.getMonth();
                  const appts = data.monthAppts.filter((a) => sameDay(new Date(a.start_at), d));
                  const rec = appts.filter((a) => a.type === 'RECEBIMENTO').length;
                  const exp = appts.length - rec;
                  const active = sameDay(d, selected);
                  return (
                    <Pressable key={i} onPress={() => { setSelected(d); setMode('dia'); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 8, backgroundColor: active ? colors.primarySoft : 'transparent' }}>
                      <Text style={{ fontWeight: '700', color: inMonth ? colors.ink : '#B8BFC4' }}>{d.getDate()}</Text>
                      <Text style={{ fontSize: 11, color: colors.ok }}>{rec ? `↓${rec}` : ' '}</Text>
                      <Text style={{ fontSize: 11, color: colors.info }}>{exp ? `↑${exp}` : ' '}</Text>
                    </Pressable>
                  );
                })}
              </Row>
            ))}
          </View>
        )}
        <Row style={{ paddingHorizontal: space(4), marginTop: space(2), justifyContent: 'space-between' }}>
          <Chips
            value={type}
            onChange={setType}
            options={[
              { value: 'TODOS', label: 'Todos' },
              { value: 'RECEBIMENTO', label: '↓ Receb.' },
              { value: 'EXPEDICAO', label: '↑ Exped.' },
            ]}
          />
          <Pressable onPress={() => setMode(mode === 'dia' ? 'mes' : 'dia')} style={{ marginBottom: space(3) }}>
            <Ionicons name={mode === 'dia' ? 'calendar-outline' : 'list-outline'} size={24} color={colors.primary} />
          </Pressable>
        </Row>
      </View>

      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(20) }}>
        <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink, marginBottom: space(2) }}>
          {fmtDayLabel(selected)} · {dayAppts.length} agendamento(s)
        </Text>
        {data.docks.map((dock) => {
          const list = dayAppts.filter((a) => a.dock_id === dock.id);
          return (
            <View key={dock.id} style={{ marginBottom: space(4) }}>
              <Row style={{ marginBottom: space(2) }}>
                <Ionicons name="git-commit-outline" size={18} color={colors.primary} />
                <Text style={{ marginLeft: 6, fontWeight: '700', color: colors.ink }}>{dock.name}</Text>
                <Muted style={{ marginLeft: 8 }}>
                  {dock.type === 'MISTA' ? 'Mista' : dock.type === 'RECEBIMENTO' ? 'Recebimento' : 'Expedição'} · {dock.open_time}–{dock.close_time}
                </Muted>
              </Row>
              {list.length === 0 && <Muted style={{ marginLeft: 24 }}>Livre</Muted>}
              {list.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => nav.navigate('AppointmentDetail', { id: a.id })}
                  style={({ pressed }) => [
                    ui.card,
                    { flexDirection: 'row', padding: space(3), borderLeftWidth: 5, borderLeftColor: a.type === 'RECEBIMENTO' ? colors.ok : colors.info },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={{ width: 56 }}>
                    <Text style={{ fontWeight: '800', color: colors.ink }}>{fmtTime(a.start_at)}</Text>
                    <Muted>{fmtTime(a.end_at)}</Muted>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                      {a.type === 'RECEBIMENTO' ? '↓ ' : '↑ '}
                      {a.partner}
                    </Text>
                    <Muted>
                      {[a.carrier, a.vehicle_plate, a.document].filter(Boolean).join(' · ')}
                    </Muted>
                  </View>
                  <Badge {...APPT_STATUS[a.status]} />
                </Pressable>
              ))}
            </View>
          );
        })}
        {data.docks.length === 0 && <Empty icon="git-commit-outline" text="Cadastre docas em Mais › Docas." />}
      </ScrollView>

      <View style={{ position: 'absolute', right: space(4), bottom: space(4) }}>
        <Button title="Agendar" icon="add" onPress={() => nav.navigate('AppointmentForm', { date: selected.toISOString() })} />
      </View>
    </View>
  );
}
