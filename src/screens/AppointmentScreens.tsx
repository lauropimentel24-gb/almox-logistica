import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Badge, Button, Card, Chips, Empty, Field, Muted, Row, Screen, Section } from '../components/ui';
import { dockSlots, getAppointment, listDocks, saveAppointment, setAppointmentStatus } from '../db/repo';
import type { AppointmentStatus, AppointmentType } from '../db/types';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { addDays, fmtDateTime, fmtDayLabel, fmtTime, sameDay, startOfDay } from '../utils/format';
import { attempt, useFocusData } from '../utils/hooks';
import { APPT_STATUS } from '../utils/labels';

// ---------------------------------------------------------------- Formulário com janelas de horário

export function AppointmentFormScreen({ route, navigation }: ScreenProps<'AppointmentForm'>) {
  const editing = route.params?.id ? getAppointment(route.params.id) : null;
  const initialDay = startOfDay(editing ? new Date(editing.start_at) : route.params?.date ? new Date(route.params.date) : new Date());
  const [type, setType] = useState<AppointmentType>(editing?.type ?? route.params?.type ?? 'RECEBIMENTO');
  const docks = useMemo(() => listDocks(), []);
  const eligible = docks.filter((d) => d.type === 'MISTA' || d.type === type);
  const [dockId, setDockId] = useState<string>(editing?.dock_id ?? eligible[0]?.id ?? '');
  const [day, setDay] = useState(initialDay);
  const [slotStart, setSlotStart] = useState<string | null>(editing?.start_at ?? null);
  const [slotsCount, setSlotsCount] = useState(() => {
    const d = docks.find((x) => x.id === editing?.dock_id);
    if (!editing || !d) return 1;
    const mins = (new Date(editing.end_at).getTime() - new Date(editing.start_at).getTime()) / 60000;
    return Math.max(1, Math.min(4, Math.round(mins / d.slot_minutes)));
  });
  const [partner, setPartner] = useState(editing?.partner ?? '');
  const [carrier, setCarrier] = useState(editing?.carrier ?? '');
  const [plate, setPlate] = useState(editing?.vehicle_plate ?? '');
  const [driver, setDriver] = useState(editing?.driver ?? '');
  const [doc, setDoc] = useState(editing?.document ?? '');
  const [volumes, setVolumes] = useState(editing?.volumes != null ? String(editing.volumes) : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');

  const isEditing = !!editing;
  useEffect(() => {
    navigation.setOptions({ title: isEditing ? 'Editar agendamento' : 'Novo agendamento' });
  }, [navigation, isEditing]);

  const chooseType = (next: AppointmentType) => {
    const options = docks.filter((d) => d.type === 'MISTA' || d.type === next);
    setType(next);
    if (!options.some((d) => d.id === dockId)) setDockId(options[0]?.id ?? '');
    setSlotStart(null);
  };

  const dock = docks.find((d) => d.id === dockId);
  const slots = dock ? dockSlots(dock, day, editing?.id) : [];
  const days = Array.from({ length: 14 }, (_, i) => addDays(startOfDay(new Date()), i));
  if (!days.some((d) => sameDay(d, day))) days.unshift(day);

  const startIdx = slots.findIndex((s) => s.start.toISOString() === slotStart);
  const chosen = startIdx >= 0 ? slots.slice(startIdx, startIdx + slotsCount) : [];
  const chosenOk = chosen.length === slotsCount && chosen.every((s) => !s.busy);

  const save = () => {
    if (!dock) return Alert.alert('Atenção', 'Selecione uma doca.');
    if (startIdx < 0) return Alert.alert('Atenção', 'Escolha uma janela de horário.');
    if (!chosenOk) return Alert.alert('Atenção', 'A duração escolhida passa por um horário ocupado ou pelo fechamento da doca.');
    const ok = attempt(() =>
      saveAppointment({
        id: editing?.id,
        type,
        dock_id: dock.id,
        partner,
        carrier,
        vehicle_plate: plate,
        driver,
        document: doc,
        volumes: volumes ? Number(volumes) : null,
        start_at: chosen[0].start.toISOString(),
        end_at: chosen[chosen.length - 1].end.toISOString(),
        notes,
      }),
    );
    if (ok) navigation.goBack();
  };

  return (
    <Screen>
      <Chips
        value={type}
        onChange={chooseType}
        options={[
          { value: 'RECEBIMENTO', label: '↓ Recebimento' },
          { value: 'EXPEDICAO', label: '↑ Expedição' },
        ]}
      />
      <Chips label="Doca" value={dockId} onChange={(v) => { setDockId(v); setSlotStart(null); }} options={eligible.map((d) => ({ value: d.id, label: d.name }))} />
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink, marginBottom: 6 }}>Dia</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space(3) }}>
        {days.map((d) => {
          const active = sameDay(d, day);
          return (
            <Pressable key={d.toISOString()} onPress={() => { setDay(d); setSlotStart(null); }} style={{ paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, borderRadius: 10, borderWidth: 1, borderColor: active ? colors.primary : colors.line, backgroundColor: active ? colors.primary : '#fff' }}>
              <Text style={{ color: active ? '#fff' : colors.ink, fontWeight: '600', fontSize: 15 }}>{fmtDayLabel(d)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink, marginBottom: 6 }}>
        Janela de horário {dock ? `(${dock.slot_minutes} min)` : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space(3) }}>
        {slots.length === 0 && <Muted>Sem janelas para esta doca.</Muted>}
        {slots.map((s, i) => {
          const sel = startIdx >= 0 && i >= startIdx && i < startIdx + slotsCount;
          const disabled = !!s.busy || s.past;
          return (
            <Pressable
              key={s.start.toISOString()}
              disabled={disabled}
              onPress={() => setSlotStart(s.start.toISOString())}
              style={{
                width: '23%',
                paddingVertical: 10,
                borderRadius: 8,
                alignItems: 'center',
                backgroundColor: sel ? colors.primary : s.busy ? colors.dangerSoft : s.past ? '#ECEEEC' : '#fff',
                borderWidth: 1,
                borderColor: sel ? colors.primary : s.busy ? colors.dangerSoft : colors.line,
              }}
            >
              <Text style={{ fontWeight: '700', color: sel ? '#fff' : s.busy ? colors.danger : s.past ? '#A8B0B5' : colors.ink }}>{fmtTime(s.start)}</Text>
              <Text style={{ fontSize: 11, color: sel ? '#fff' : colors.muted }}>{s.busy ? 'ocupado' : s.past ? 'passou' : 'livre'}</Text>
            </Pressable>
          );
        })}
      </View>
      <Chips
        label="Duração"
        value={String(slotsCount)}
        onChange={(v) => setSlotsCount(Number(v))}
        options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: durationLabel(n * (dock?.slot_minutes ?? 60)) }))}
      />
      {startIdx >= 0 && (
        <Text style={{ color: chosenOk ? colors.ok : colors.danger, marginBottom: space(3), fontWeight: '600' }}>
          {chosenOk ? `✓ ${fmtTime(chosen[0].start)}–${fmtTime(chosen[chosen.length - 1].end)} disponível` : '✗ Conflito com outro agendamento ou fechamento da doca'}
        </Text>
      )}

      <Field label={type === 'RECEBIMENTO' ? 'Fornecedor *' : 'Cliente / destino *'} value={partner} onChangeText={setPartner} />
      <Field label="Transportadora" value={carrier} onChangeText={setCarrier} />
      <Row style={{ gap: space(2) }}>
        <Field label="Placa" value={plate} onChangeText={setPlate} autoCapitalize="characters" containerStyle={{ flex: 1 }} placeholder="ABC1D23" />
        <Field label="Volumes" value={volumes} onChangeText={setVolumes} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
      </Row>
      <Field label="Motorista" value={driver} onChangeText={setDriver} />
      <Field label={type === 'RECEBIMENTO' ? 'Nota fiscal / pedido de compra' : 'Pedido / romaneio'} value={doc} onChangeText={setDoc} />
      <Field label="Observações" value={notes} onChangeText={setNotes} multiline placeholder="Carga refrigerada, paletizada, exige empilhadeira…" />
      <Button title="Salvar agendamento" icon="checkmark" onPress={save} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Detalhe e fluxo de status

const NEXT: Partial<Record<AppointmentStatus, { to: AppointmentStatus; label: string }>> = {
  AGENDADO: { to: 'CHEGOU', label: 'Registrar chegada na portaria' },
  CHEGOU: { to: 'EM_DOCA', label: 'Encostou na doca' },
  EM_DOCA: { to: 'CONCLUIDO', label: 'Concluir operação' },
};

export function AppointmentDetailScreen({ route, navigation }: ScreenProps<'AppointmentDetail'>) {
  const { id } = route.params;
  const [a, reload] = useFocusData(useCallback(() => getAppointment(id), [id]));
  if (!a) return <Empty text="Agendamento não encontrado." />;
  const next = NEXT[a.status];
  const delay = a.arrived_at ? Math.round((new Date(a.arrived_at).getTime() - new Date(a.start_at).getTime()) / 60000) : null;

  const set = (s: AppointmentStatus) => {
    attempt(() => setAppointmentStatus(id, s));
    reload();
  };

  return (
    <Screen>
      <Card style={{ borderLeftWidth: 5, borderLeftColor: a.type === 'RECEBIMENTO' ? colors.ok : colors.info }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Muted>{a.type === 'RECEBIMENTO' ? '↓ RECEBIMENTO' : '↑ EXPEDIÇÃO'}</Muted>
          <Badge {...APPT_STATUS[a.status]} />
        </Row>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 4 }}>{a.partner}</Text>
        <Text style={{ marginTop: space(2), color: colors.ink, fontWeight: '600' }}>
          {fmtDayLabel(new Date(a.start_at))} · {fmtTime(a.start_at)}–{fmtTime(a.end_at)} · {a.dock_name}
        </Text>
      </Card>
      <Card>
        <Detail label="Transportadora" value={a.carrier} />
        <Detail label="Placa" value={a.vehicle_plate} />
        <Detail label="Motorista" value={a.driver} />
        <Detail label="Documento" value={a.document} />
        <Detail label="Volumes" value={a.volumes != null ? String(a.volumes) : null} />
        <Detail label="Chegada" value={a.arrived_at ? `${fmtDateTime(a.arrived_at)}${delay != null ? ` (${delay > 0 ? '+' : ''}${delay} min)` : ''}` : null} />
        <Detail label="Conclusão" value={a.finished_at ? fmtDateTime(a.finished_at) : null} />
        <Detail label="Observações" value={a.notes} />
      </Card>

      <View style={{ gap: space(2) }}>
        {next && <Button title={next.label} icon="arrow-forward-circle" onPress={() => set(next.to)} />}
        {a.status === 'CONCLUIDO' && a.type === 'RECEBIMENTO' && (
          <Button title="Lançar entrada dos materiais" icon="arrow-down-circle" variant="accent" onPress={() => navigation.navigate('Movement', { type: 'ENTRADA' })} />
        )}
        {a.status === 'AGENDADO' && (
          <>
            <Button title="Editar / reagendar" icon="create-outline" variant="secondary" onPress={() => navigation.navigate('AppointmentForm', { id })} />
            <Button title="Não compareceu" icon="close-circle-outline" variant="ghost" onPress={() => set('NAO_COMPARECEU')} />
            <Button
              title="Cancelar agendamento"
              icon="ban"
              variant="ghost"
              onPress={() => Alert.alert('Cancelar', 'Liberar a janela desta doca?', [{ text: 'Não' }, { text: 'Sim, cancelar', style: 'destructive', onPress: () => set('CANCELADO') }])}
            />
          </>
        )}
      </View>
      <Section title="Fluxo">
        <Muted>Agendado → Portaria → Em doca → Concluído. O horário de chegada alimenta o indicador de pontualidade no painel.</Muted>
      </Section>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <Muted>{label}</Muted>
      <Text style={{ color: colors.ink, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 }}>{value || '—'}</Text>
    </Row>
  );
}

function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  const h = min / 60;
  return `${String(h).replace('.', ',')} h`;
}
