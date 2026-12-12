import React, { useCallback, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Button, Card, Chips, Empty, Field, ListItem, Muted, Row, Screen, Section, type IconName } from '../components/ui';
import { getSetting, setSetting } from '../db/database';
import {
  dashboard,
  listDocks,
  listLocations,
  listMovements,
  pendingSyncCount,
  saveDock,
  saveLocation,
} from '../db/repo';
import { seedDatabase } from '../db/seed';
import type { DockType, MovementType } from '../db/types';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { fmtDateTime, fmtQty } from '../utils/format';
import { attempt, useFocusData } from '../utils/hooks';
import { MOVEMENT_COLOR, MOVEMENT_LABEL } from '../utils/labels';

// ---------------------------------------------------------------- Alertas

export function AlertsScreen({ navigation }: ScreenProps<'Alerts'>) {
  const [d] = useFocusData(useCallback(() => dashboard(), []));
  const zero = d.lowStock.filter((m) => m.quantity <= 0);
  const low = d.lowStock.filter((m) => m.quantity > 0);
  const item = (m: (typeof d.lowStock)[number]) => (
    <ListItem
      key={m.id}
      icon={m.quantity <= 0 ? 'alert-circle' : 'warning-outline'}
      iconColor={m.quantity <= 0 ? colors.danger : '#B76E00'}
      title={m.name}
      subtitle={`${m.sku} · ${m.location_code ?? '—'} · saldo ${fmtQty(m.quantity)} / mín. ${fmtQty(m.min_stock)} ${m.unit}${m.max_stock != null ? ` · repor ${fmtQty(m.max_stock - m.quantity)}` : ''}`}
      onPress={() => navigation.navigate('MaterialDetail', { id: m.id })}
    />
  );
  return (
    <Screen>
      <Muted>Itens com saldo igual ou abaixo do estoque mínimo. A sugestão de reposição completa até o estoque máximo.</Muted>
      <Section title={`Sem estoque (${zero.length})`}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>{zero.length ? zero.map(item) : <Empty icon="happy-outline" text="Nenhum item zerado." />}</Card>
      </Section>
      <Section title={`Abaixo do mínimo (${low.length})`}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>{low.length ? low.map(item) : <Empty icon="happy-outline" text="Nenhum item abaixo do mínimo." />}</Card>
      </Section>
    </Screen>
  );
}

// ---------------------------------------------------------------- Histórico geral

export function HistoryScreen({ navigation }: ScreenProps<'History'>) {
  const [type, setType] = useState<MovementType | ''>('');
  const [moves] = useFocusData(useCallback(() => listMovements({ type: type || undefined, limit: 300 }), [type]));
  return (
    <Screen>
      <Chips
        value={type}
        onChange={setType}
        options={[{ value: '', label: 'Todas' }, ...(Object.keys(MOVEMENT_LABEL) as MovementType[]).map((t) => ({ value: t, label: MOVEMENT_LABEL[t] }))]}
      />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {moves.length === 0 && <Empty text="Nenhuma movimentação." />}
        {moves.map((mv) => (
          <ListItem
            key={mv.id}
            icon={mv.type === 'ENTRADA' ? 'arrow-down-circle' : mv.type === 'SAIDA' ? 'arrow-up-circle' : mv.type === 'TRANSFERENCIA' ? 'swap-horizontal' : 'create'}
            iconColor={MOVEMENT_COLOR[mv.type]}
            title={`${mv.material_name} · ${mv.type === 'SAIDA' ? '-' : mv.type === 'AJUSTE' && mv.quantity > 0 ? '+' : mv.type === 'ENTRADA' ? '+' : ''}${fmtQty(mv.quantity)} ${mv.unit}`}
            subtitle={`${MOVEMENT_LABEL[mv.type]} · ${fmtDateTime(mv.created_at)} · ${[mv.from_code, mv.to_code].filter(Boolean).join(' → ')}${mv.document ? ' · ' + mv.document : ''} · ${mv.user_name}`}
            onPress={() => navigation.navigate('MaterialDetail', { id: mv.material_id })}
          />
        ))}
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Endereços

export function LocationsScreen() {
  const [locs, reload] = useFocusData(useCallback(() => listLocations(), []));
  const [street, setStreet] = useState('');
  const [shelf, setShelf] = useState('');
  const [position, setPosition] = useState('');
  const add = () => {
    if (attempt(() => saveLocation({ street, shelf, position, description: null }))) {
      setPosition('');
      reload();
    }
  };
  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: '800', color: colors.ink, marginBottom: space(2) }}>Novo endereço</Text>
        <Row style={{ gap: space(2) }}>
          <Field label="Rua" value={street} onChangeText={setStreet} autoCapitalize="characters" containerStyle={{ flex: 1 }} placeholder="A" />
          <Field label="Prateleira" value={shelf} onChangeText={setShelf} keyboardType="number-pad" containerStyle={{ flex: 1 }} placeholder="01" />
          <Field label="Posição" value={position} onChangeText={setPosition} keyboardType="number-pad" containerStyle={{ flex: 1 }} placeholder="01" />
        </Row>
        <Button title="Adicionar" icon="add" onPress={add} disabled={!street || !shelf || !position} />
      </Card>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {locs.map((l) => (
          <ListItem key={l.id} icon="location-outline" title={l.code} subtitle={`Rua ${l.street} · Prateleira ${l.shelf} · Posição ${l.position}`} />
        ))}
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Docas

export function DocksScreen() {
  const [docks, reload] = useFocusData(useCallback(() => listDocks(false), []));
  const [name, setName] = useState('');
  const [type, setType] = useState<DockType>('MISTA');
  const [open, setOpen] = useState('07:00');
  const [close, setClose] = useState('18:00');
  const [slot, setSlot] = useState('60');
  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: '800', color: colors.ink, marginBottom: space(2) }}>Nova doca</Text>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Doca 04" />
        <Chips label="Uso" value={type} onChange={setType} options={[{ value: 'RECEBIMENTO', label: 'Recebimento' }, { value: 'EXPEDICAO', label: 'Expedição' }, { value: 'MISTA', label: 'Mista' }]} />
        <Row style={{ gap: space(2) }}>
          <Field label="Abre" value={open} onChangeText={setOpen} containerStyle={{ flex: 1 }} />
          <Field label="Fecha" value={close} onChangeText={setClose} containerStyle={{ flex: 1 }} />
          <Field label="Janela (min)" value={slot} onChangeText={setSlot} keyboardType="number-pad" containerStyle={{ flex: 1 }} />
        </Row>
        <Button
          title="Adicionar doca"
          icon="add"
          onPress={() => {
            if (attempt(() => saveDock({ name, type, open_time: open, close_time: close, slot_minutes: Number(slot), active: 1 }))) {
              setName('');
              reload();
            }
          }}
        />
      </Card>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {docks.map((d) => (
          <ListItem
            key={d.id}
            icon="git-commit-outline"
            iconColor={d.active ? colors.primary : colors.muted}
            title={`${d.name}${d.active ? '' : ' (inativa)'}`}
            subtitle={`${d.type === 'MISTA' ? 'Mista' : d.type === 'RECEBIMENTO' ? 'Recebimento' : 'Expedição'} · ${d.open_time}–${d.close_time} · janelas de ${d.slot_minutes} min`}
            right={
              <Button
                small
                variant="ghost"
                title={d.active ? 'Desativar' : 'Ativar'}
                onPress={() => {
                  attempt(() => saveDock({ ...d, active: d.active ? 0 : 1 }));
                  reload();
                }}
              />
            }
          />
        ))}
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Menu "Mais"

export function MoreScreen() {
  const nav = useNavigation();
  const [user, setUser] = useState(getSetting('user_name', 'Almoxarife'));
  const [sync, reload] = useFocusData(useCallback(() => pendingSyncCount(), []));
  const items: { icon: IconName; title: string; sub: string; go: () => void }[] = [
    { icon: 'help-circle-outline', title: 'Como usar o aplicativo', sub: 'Tutorial passo a passo', go: () => nav.navigate('Tutorial') },
    { icon: 'speedometer-outline', title: 'Resumo do dia', sub: 'Indicadores do almoxarifado', go: () => nav.navigate('Painel') },
    { icon: 'clipboard-outline', title: 'Pedidos de material (requisições)', sub: 'Abrir, aprovar e atender', go: () => nav.navigate('Requisitions') },
    { icon: 'checkbox-outline', title: 'Contar estoque (inventário)', sub: 'Contagem e ajustes', go: () => nav.navigate('Inventories') },
    { icon: 'warning-outline', title: 'Alertas de estoque baixo', sub: 'Itens abaixo do mínimo', go: () => nav.navigate('Alerts') },
    { icon: 'time-outline', title: 'Histórico de movimentações', sub: 'Entradas, saídas, transferências e ajustes', go: () => nav.navigate('History') },
    { icon: 'swap-horizontal', title: 'Transferência entre endereços', sub: 'Mover saldo de um endereço para outro', go: () => nav.navigate('Movement', { type: 'TRANSFERENCIA' }) },
    { icon: 'location-outline', title: 'Endereços', sub: 'Rua · prateleira · posição', go: () => nav.navigate('Locations') },
    { icon: 'git-commit-outline', title: 'Docas', sub: 'Horários e janelas de agendamento', go: () => nav.navigate('Docks') },
  ];
  return (
    <Screen>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {items.map((i) => (
          <ListItem key={i.title} icon={i.icon} title={i.title} subtitle={i.sub} onPress={i.go} />
        ))}
      </Card>
      <Section title="Operador">
        <Field label="Nome usado nas movimentações" value={user} onChangeText={setUser} onEndEditing={() => setSetting('user_name', user.trim() || 'Almoxarife')} />
      </Section>
      <Section title="Dados e sincronização">
        <Card>
          <Muted>
            Dados salvos somente neste aparelho. A fila local tem {sync} registro(s). Não há sincronização nem backup automático.
          </Muted>
          <View style={{ marginTop: space(3) }}>
            <Button
              title="Restaurar dados de exemplo"
              icon="refresh"
              variant="ghost"
              onPress={() =>
                Alert.alert('Restaurar dados de exemplo', 'Isso apaga todos os dados do aparelho e recria o exemplo. Continuar?', [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Apagar e recriar',
                    style: 'destructive',
                    onPress: () => {
                      if (attempt(() => seedDatabase(true))) {
                        reload();
                        Alert.alert('Pronto', 'Dados de exemplo recriados.');
                      }
                    },
                  },
                ])
              }
            />
          </View>
        </Card>
      </Section>
      <Muted style={{ textAlign: 'center', marginTop: space(6) }}>Almox · v1.0.0 · offline-first</Muted>
    </Screen>
  );
}
