import React, { useCallback, useLayoutEffect } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Empty, ListItem, Muted, Row, Screen, Section } from '../components/ui';
import { deleteMaterial, getBalances, getMaterial, listMovements } from '../db/repo';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { fmtDateTime, fmtMoney, fmtQty } from '../utils/format';
import { attempt, useFocusData } from '../utils/hooks';
import { MOVEMENT_COLOR, MOVEMENT_LABEL } from '../utils/labels';

export default function MaterialDetailScreen({ route, navigation }: ScreenProps<'MaterialDetail'>) {
  const { id } = route.params;
  const [data] = useFocusData(useCallback(() => ({ m: getMaterial(id), balances: getBalances(id), moves: listMovements({ materialId: id, limit: 50 }) }), [id]));
  const { m, balances, moves } = data;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable hitSlop={10} onPress={() => navigation.navigate('MaterialForm', { id })}>
          <Ionicons name="create-outline" size={24} color="#fff" />
        </Pressable>
      ),
    });
  }, [navigation, id]);

  if (!m) return <Empty text="Material não encontrado." />;
  const low = m.quantity <= m.min_stock;

  return (
    <Screen>
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingRight: space(2) }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{m.name}</Text>
            <Muted>
              SKU {m.sku} {m.barcode ? `· EAN ${m.barcode}` : ''}
            </Muted>
          </View>
          {low ? <Badge label={m.quantity <= 0 ? 'SEM ESTOQUE' : 'ABAIXO DO MÍNIMO'} color={colors.danger} bg={colors.dangerSoft} /> : <Badge label="OK" color={colors.ok} bg={colors.okSoft} />}
        </Row>
        <Row style={{ marginTop: space(4), justifyContent: 'space-between' }}>
          <Info label="Saldo" value={`${fmtQty(m.quantity)} ${m.unit}`} strong color={low ? colors.danger : colors.ink} />
          <Info label="Mínimo" value={fmtQty(m.min_stock)} />
          <Info label="Máximo" value={m.max_stock == null ? '—' : fmtQty(m.max_stock)} />
          <Info label="Custo un." value={fmtMoney(m.unit_cost)} />
        </Row>
        <Row style={{ marginTop: space(3), gap: space(4) }}>
          <Muted>Endereço padrão: {m.location_code ?? '—'}</Muted>
          <Muted>Categoria: {m.category ?? '—'}</Muted>
        </Row>
        {low && m.max_stock != null && (
          <Text style={{ marginTop: space(3), color: '#8A6100', backgroundColor: colors.accentSoft, padding: space(2), borderRadius: 6, fontSize: 15 }}>
            Sugestão de reposição: {fmtQty(m.max_stock - m.quantity)} {m.unit} (até o máximo)
          </Text>
        )}
      </Card>

      <Row style={{ gap: space(2), flexWrap: 'wrap' }}>
        <Button title="Entrada" icon="arrow-down" small style={{ flex: 1 }} onPress={() => navigation.navigate('Movement', { type: 'ENTRADA', materialId: id })} />
        <Button title="Saída" icon="arrow-up" small variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('Movement', { type: 'SAIDA', materialId: id })} />
        <Button title="Transferir" icon="swap-horizontal" small variant="ghost" style={{ flex: 1 }} onPress={() => navigation.navigate('Movement', { type: 'TRANSFERENCIA', materialId: id })} />
      </Row>

      <Section title="Saldo por endereço">
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {balances.length === 0 && <Empty icon="location-outline" text="Sem saldo em nenhum endereço." />}
          {balances.map((b) => (
            <ListItem key={b.location_id} icon="location" title={b.location_code} right={<Text style={{ fontWeight: '700', color: colors.ink }}>{fmtQty(b.quantity)} {m.unit}</Text>} />
          ))}
        </Card>
      </Section>

      <Section title="Histórico de movimentações">
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {moves.length === 0 && <Empty text="Nenhuma movimentação." />}
          {moves.map((mv) => (
            <ListItem
              key={mv.id}
              icon={mv.type === 'ENTRADA' ? 'arrow-down-circle' : mv.type === 'SAIDA' ? 'arrow-up-circle' : mv.type === 'TRANSFERENCIA' ? 'swap-horizontal' : 'create'}
              iconColor={MOVEMENT_COLOR[mv.type]}
              title={`${MOVEMENT_LABEL[mv.type]} · ${mv.quantity > 0 && mv.type === 'AJUSTE' ? '+' : ''}${fmtQty(mv.quantity)} ${mv.unit}`}
              subtitle={`${fmtDateTime(mv.created_at)} · ${mv.from_code ?? ''}${mv.from_code && mv.to_code ? ' → ' : ''}${mv.to_code ?? ''} · saldo ${fmtQty(mv.balance_after)}${mv.document ? ' · ' + mv.document : ''}${mv.reason ? ' · ' + mv.reason : ''} · ${mv.user_name}`}
            />
          ))}
        </Card>
      </Section>

      <Button
        title="Excluir material"
        variant="ghost"
        icon="trash-outline"
        style={{ marginTop: space(6) }}
        onPress={() =>
          Alert.alert('Excluir material', `Excluir ${m.name}? O histórico é mantido.`, [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Excluir', style: 'destructive', onPress: () => attempt(() => deleteMaterial(id)) && navigation.goBack() },
          ])
        }
      />
    </Screen>
  );
}

function Info({ label, value, strong, color = colors.ink }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View>
      <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: strong ? 18 : 15, fontWeight: strong ? '800' : '600', color }}>{value}</Text>
    </View>
  );
}
