import React, { useCallback, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { Badge, Bar, Button, Card, Chips, Empty, Field, Muted, Row, Screen, Section } from '../components/ui';
import { findMaterialByCode, finishCount, getCount, getCountItems, listCategories, listCounts, listLocations, openCount, setCounted } from '../db/repo';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { fmtDateTime, fmtQty, parseNum } from '../utils/format';
import { attempt, useFocusData } from '../utils/hooks';
import { scanBus } from '../utils/scanBus';

export function InventoriesScreen({ navigation }: ScreenProps<'Inventories'>) {
  const [counts, reload] = useFocusData(useCallback(() => listCounts(), []));
  const streets = Array.from(new Set(listLocations().map((l) => l.street)));
  const cats = listCategories();
  const [name, setName] = useState('');
  const [street, setStreet] = useState('');
  const [cat, setCat] = useState('');

  const open = () => {
    let id = '';
    const label = name || `Inventário ${street ? 'rua ' + street : cat ? cat : 'geral'}`;
    if (attempt(() => (id = openCount(label, { street, category: cat })))) {
      setName('');
      reload();
      navigation.navigate('InventoryCount', { id });
    }
  };

  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink, marginBottom: space(2) }}>Abrir contagem</Text>
        <Muted style={{ marginBottom: space(3) }}>
          Contagem cíclica: congela o saldo esperado de cada item/endereço; ao finalizar, as divergências viram ajustes no histórico.
        </Muted>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="ex.: Cíclico semanal" />
        <Chips label="Rua" value={street} onChange={setStreet} options={[{ value: '', label: 'Todas' }, ...streets.map((s) => ({ value: s, label: `Rua ${s}` }))]} />
        <Chips label="Categoria" value={cat} onChange={setCat} options={[{ value: '', label: 'Todas' }, ...cats.map((c) => ({ value: c, label: c }))]} />
        <Button title="Iniciar inventário" icon="play" onPress={open} />
      </Card>

      <Section title="Inventários">
        {counts.length === 0 && <Empty text="Nenhum inventário." />}
        {counts.map((c) => {
          const acc = c.counted_items ? ((c.counted_items - c.divergent) / c.counted_items) * 100 : null;
          return (
            <Card key={c.id} onPress={() => navigation.navigate('InventoryCount', { id: c.id })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ fontWeight: '700', color: colors.ink, flex: 1 }}>{c.name}</Text>
                <Badge label={c.status === 'ABERTO' ? 'Em contagem' : 'Finalizado'} color={c.status === 'ABERTO' ? '#8A6100' : colors.ok} bg={c.status === 'ABERTO' ? colors.accentSoft : colors.okSoft} />
              </Row>
              <Muted>
                {fmtDateTime(c.created_at)} · {c.counted_items}/{c.total} contados · {c.divergent} divergência(s)
                {acc != null ? ` · acurácia ${acc.toFixed(0)}%` : ''}
              </Muted>
              <View style={{ marginTop: space(2) }}>
                <Bar value={c.counted_items} max={c.total} />
              </View>
            </Card>
          );
        })}
      </Section>
    </Screen>
  );
}

export function InventoryCountScreen({ route, navigation }: ScreenProps<'InventoryCount'>) {
  const { id } = route.params;
  const [data, reload] = useFocusData(useCallback(() => ({ c: getCount(id), items: getCountItems(id) }), [id]));
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'todos' | 'pendentes' | 'divergentes'>('todos');
  const [focus, setFocus] = useState<string | null>(null);
  const { c, items } = data;
  if (!c) return <Empty text="Inventário não encontrado." />;
  const closed = c.status === 'FINALIZADO';

  const commit = (itemId: string, text: string) => {
    const v = text.trim() === '' ? null : parseNum(text);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    if (attempt(() => setCounted(itemId, v))) {
      setFocus(null);
      reload();
    }
  };

  const scan = () => {
    scanBus.listen((code) => {
      const m = findMaterialByCode(code);
      const matches = items.filter((i) => i.material_id === m?.id && i.counted == null);
      if (matches.length > 1) {
        setFocus(null);
        setFilter('pendentes');
        return Alert.alert('Confira o endereço', 'Este material está em mais de uma posição. Selecione na lista a posição que está contando.');
      }
      const item = matches[0];
      if (!item) return Alert.alert('Item fora da lista', `O código ${code} não está pendente nesta contagem.`);
      setFocus(item.id);
    });
    navigation.navigate('Scanner', { mode: 'pick' });
  };

  const counted = items.filter((i) => i.counted != null).length;
  const divergent = items.filter((i) => i.counted != null && i.counted !== i.expected);
  const shown = items.filter((i) => focus ? i.id === focus : (filter === 'pendentes' ? i.counted == null : filter === 'divergentes' ? i.counted != null && i.counted !== i.expected : true));

  const finish = () =>
    Alert.alert('Finalizar inventário', `${divergent.length} divergência(s) serão lançadas como ajuste de estoque. Confirmar?`, [
      { text: 'Voltar' },
      {
        text: 'Finalizar',
        onPress: () => {
          let n = 0;
          if (attempt(() => (n = finishCount(id).adjustments))) {
            Alert.alert('Inventário finalizado', `${n} ajuste(s) registrados.`);
          }
          reload();
        },
      },
    ]);

  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: '800', fontSize: 20, color: colors.ink }}>{c.name}</Text>
        <Muted>
          {counted}/{items.length} contados · {divergent.length} divergência(s)
        </Muted>
        <View style={{ marginTop: space(2) }}>
          <Bar value={counted} max={items.length} />
        </View>
        {!closed && <Muted style={{ marginTop: space(2) }}>Conte sem olhar o saldo do sistema (contagem cega). Se houver movimentação, reconte o item no endereço afetado.</Muted>}
      </Card>
      {!closed && <Button title="Ler código para contar" icon="barcode-outline" variant="secondary" onPress={scan} style={{ marginBottom: space(3) }} />}
      {focus && <Button title="Mostrar todos os itens" small variant="ghost" onPress={() => setFocus(null)} style={{ marginBottom: space(3) }} />}
      <Chips
        value={filter}
        onChange={(v) => { setFocus(null); setFilter(v); }}
        options={[
          { value: 'todos', label: 'Todos' },
          { value: 'pendentes', label: 'Pendentes' },
          { value: 'divergentes', label: 'Divergentes' },
        ]}
      />
      {shown.map((i) => {
        const diff = i.counted != null ? i.counted - i.expected : null;
        return (
          <Card key={i.id} style={{ paddingVertical: space(3) }}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{i.material_name}</Text>
                <Muted>
                  {i.location_code} · {i.material_sku} · {i.unit}
                  {i.counted != null ? ` · esperado ${fmtQty(i.expected)}` : ''}
                </Muted>
                {diff != null && diff !== 0 && (
                  <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 14, marginTop: 2 }}>
                    Diferença {diff > 0 ? '+' : ''}
                    {fmtQty(diff)}
                  </Text>
                )}
              </View>
              {closed ? (
                <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink }}>{fmtQty(i.counted ?? 0)}</Text>
              ) : (
                <TextInput
                  value={drafts[i.id] ?? (i.counted != null ? String(i.counted) : '')}
                  onChangeText={(t) => setDrafts((d) => ({ ...d, [i.id]: t }))}
                  onEndEditing={(e) => commit(i.id, e.nativeEvent.text)}
                  keyboardType="decimal-pad"
                  autoFocus={focus === i.id}
                  placeholder="qtd"
                  placeholderTextColor="#9AA4AC"
                  style={{ width: 80, borderWidth: 1, borderColor: diff ? colors.danger : i.counted != null ? colors.ok : colors.line, borderRadius: 8, padding: 8, textAlign: 'center', fontSize: 18, color: colors.ink }}
                />
              )}
            </Row>
          </Card>
        );
      })}
      {!closed && <Button title="Finalizar e ajustar estoque" icon="checkmark-done" onPress={finish} disabled={counted < items.length} style={{ marginTop: space(2) }} />}
      {!closed && counted < items.length && <Muted style={{ textAlign: 'center', marginTop: 6 }}>Conte todos os itens para finalizar.</Muted>}
    </Screen>
  );
}
