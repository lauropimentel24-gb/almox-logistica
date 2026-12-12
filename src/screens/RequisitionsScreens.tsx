import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Chips, Empty, Field, ListItem, Muted, Row, Screen, Section } from '../components/ui';
import { Picker } from '../components/Picker';
import {
  createRequisition,
  currentUser,
  findMaterialByCode,
  fulfillRequisition,
  getRequisition,
  getRequisitionItems,
  listMaterials,
  listRequisitions,
  setRequisitionStatus,
} from '../db/repo';
import type { Priority, RequisitionStatus } from '../db/types';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { fmtDateTime, fmtQty, parseNum } from '../utils/format';
import { attempt, useFocusData } from '../utils/hooks';
import { PRIORITY, REQ_STATUS } from '../utils/labels';
import { scanBus } from '../utils/scanBus';

// ---------------------------------------------------------------- Lista

export function RequisitionsScreen({ navigation }: ScreenProps<'Requisitions'>) {
  const [filter, setFilter] = useState<RequisitionStatus | 'TODAS'>('TODAS');
  const [items] = useFocusData(useCallback(() => listRequisitions(filter === 'TODAS' ? undefined : filter), [filter]));

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable hitSlop={10} onPress={() => navigation.navigate('RequisitionForm')}>
          <Ionicons name="add-circle-outline" size={26} color="#fff" />
        </Pressable>
      ),
    });
  }, [navigation]);

  return (
    <Screen>
      <Chips
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'TODAS', label: 'Todas' },
          { value: 'PENDENTE', label: 'Pendentes' },
          { value: 'APROVADA', label: 'Aprovadas' },
          { value: 'ATENDIDA', label: 'Atendidas' },
          { value: 'REJEITADA', label: 'Rejeitadas' },
        ]}
      />
      {items.length === 0 && <Empty icon="clipboard-outline" text="Nenhuma requisição." />}
      {items.map((r) => (
        <Card key={r.id} onPress={() => navigation.navigate('RequisitionDetail', { id: r.id })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink }}>REQ-{r.number}</Text>
            <Badge {...REQ_STATUS[r.status]} />
          </Row>
          <Text style={{ marginTop: 4, color: colors.ink }}>
            {r.requester} · {r.department}
          </Text>
          <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
            <Muted>
              {r.item_count} item(ns) · {fmtDateTime(r.created_at)}
            </Muted>
            <Text style={{ color: PRIORITY[r.priority].color, fontWeight: '700', fontSize: 14 }}>{PRIORITY[r.priority].label}</Text>
          </Row>
        </Card>
      ))}
      <Button title="Nova requisição" icon="add" onPress={() => navigation.navigate('RequisitionForm')} style={{ marginTop: space(2) }} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Formulário

export function RequisitionFormScreen({ navigation }: ScreenProps<'RequisitionForm'>) {
  const [requester, setRequester] = useState(currentUser());
  const [department, setDepartment] = useState('');
  const [priority, setPriority] = useState<Priority>('NORMAL');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<{ material_id: string; qty: string }[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const materials = useMemo(() => listMaterials(), []);
  const byId = (id: string) => materials.find((m) => m.id === id);

  const add = (id: string | null) => {
    if (!id) return;
    if (lines.some((l) => l.material_id === id)) return;
    setLines((ls) => [...ls, { material_id: id, qty: '1' }]);
    setPick(null);
  };

  const save = () => {
    const ok = attempt(() =>
      createRequisition({
        requester,
        department,
        priority,
        notes,
        items: lines.map((l) => ({ material_id: l.material_id, qty: parseNum(l.qty) })),
      }),
    );
    if (ok) navigation.goBack();
  };

  return (
    <Screen>
      <Field label="Solicitante *" value={requester} onChangeText={setRequester} />
      <Field label="Setor / centro de custo *" value={department} onChangeText={setDepartment} placeholder="Manutenção, Produção…" />
      <Chips label="Prioridade" value={priority} onChange={setPriority} options={(Object.keys(PRIORITY) as Priority[]).map((p) => ({ value: p, label: PRIORITY[p].label }))} />
      <Picker
        label="Adicionar item"
        value={pick}
        onChange={add}
        placeholder="Buscar material…"
        onScan={() => {
          scanBus.listen((c) => {
            const m = findMaterialByCode(c);
            if (m) add(m.id);
            else Alert.alert('Não encontrado', `Código ${c} não cadastrado.`);
          });
          navigation.navigate('Scanner', { mode: 'pick' });
        }}
        options={materials.map((m) => ({ value: m.id, label: m.name, sub: `${m.sku} · disponível ${fmtQty(m.quantity)} ${m.unit}` }))}
      />
      {lines.map((l, idx) => {
        const m = byId(l.material_id);
        return (
          <Card key={l.material_id} style={{ paddingVertical: space(3) }}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{m?.name}</Text>
                <Muted>
                  {m?.sku} · disponível {fmtQty(m?.quantity ?? 0)} {m?.unit}
                </Muted>
              </View>
              <TextInput
                value={l.qty}
                keyboardType="decimal-pad"
                onChangeText={(t) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, qty: t } : x)))}
                style={{ width: 70, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 8, textAlign: 'center', fontSize: 17 }}
              />
              <Pressable hitSlop={10} style={{ marginLeft: space(3) }} onPress={() => setLines((ls) => ls.filter((_, i) => i !== idx))}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </Row>
          </Card>
        );
      })}
      <Field label="Observações" value={notes} onChangeText={setNotes} multiline />
      <Button title="Enviar requisição" icon="send" onPress={save} disabled={lines.length === 0} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Detalhe

export function RequisitionDetailScreen({ route, navigation }: ScreenProps<'RequisitionDetail'>) {
  const { id } = route.params;
  const [data, reload] = useFocusData(useCallback(() => ({ r: getRequisition(id), items: getRequisitionItems(id) }), [id]));
  const { r, items } = data;
  if (!r) return <Empty text="Requisição não encontrada." />;

  const status = (s: RequisitionStatus) => {
    attempt(() => setRequisitionStatus(id, s));
    reload();
  };

  const fulfill = () => {
    let partial = false;
    if (attempt(() => (partial = fulfillRequisition(id).partial))) {
      Alert.alert(
        partial ? 'Atendimento parcial' : 'Requisição atendida',
        partial ? 'Faltou saldo para alguns itens. A requisição continua aprovada com o restante pendente.' : 'Saídas registradas e saldo atualizado.',
      );
    }
    reload();
  };

  return (
    <Screen>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 24, fontWeight: '800', color: colors.ink }}>REQ-{r.number}</Text>
          <Badge {...REQ_STATUS[r.status]} />
        </Row>
        <Text style={{ marginTop: space(2), color: colors.ink }}>
          {r.requester} · {r.department}
        </Text>
        <Muted>
          Aberta em {fmtDateTime(r.created_at)} · prioridade <Text style={{ color: PRIORITY[r.priority].color, fontWeight: '700' }}>{PRIORITY[r.priority].label}</Text>
        </Muted>
        {r.notes ? <Text style={{ marginTop: space(2), color: colors.ink }}>{r.notes}</Text> : null}
      </Card>

      <Section title="Itens">
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {items.map((i) => {
            const short = i.available < i.qty_requested - i.qty_served;
            return (
              <ListItem
                key={i.id}
                icon={i.qty_served >= i.qty_requested ? 'checkmark-circle' : short ? 'alert-circle-outline' : 'ellipse-outline'}
                iconColor={i.qty_served >= i.qty_requested ? colors.ok : short ? colors.danger : colors.muted}
                title={i.material_name}
                subtitle={`${i.material_sku} · pedido ${fmtQty(i.qty_requested)} · atendido ${fmtQty(i.qty_served)} · disponível ${fmtQty(i.available)} ${i.unit}`}
                onPress={() => navigation.navigate('MaterialDetail', { id: i.material_id })}
              />
            );
          })}
        </Card>
      </Section>

      <View style={{ gap: space(2), marginTop: space(4) }}>
        {r.status === 'PENDENTE' && (
          <>
            <Button title="Aprovar" icon="checkmark" onPress={() => status('APROVADA')} />
            <Button title="Rejeitar" icon="close" variant="ghost" onPress={() => status('REJEITADA')} />
          </>
        )}
        {r.status === 'APROVADA' && <Button title="Atender (baixar estoque)" icon="cube" onPress={fulfill} />}
        {(r.status === 'PENDENTE' || r.status === 'APROVADA') && (
          <Button title="Cancelar requisição" variant="ghost" icon="ban" onPress={() => status('CANCELADA')} />
        )}
      </View>
    </Screen>
  );
}
