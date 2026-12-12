import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Chips, Empty, styles as ui } from '../components/ui';
import { listCategories, listMaterials } from '../db/repo';
import { colors, space } from '../theme';
import { fmtQty } from '../utils/format';
import { useFocusData } from '../utils/hooks';

export default function MaterialsScreen() {
  const nav = useNavigation();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('__all');
  const [onlyLow, setOnlyLow] = useState(false);
  const [data] = useFocusData(useCallback(() => ({ items: listMaterials(q, onlyLow).filter((m) => cat === '__all' || m.category === cat), cats: listCategories() }),
    [q, cat, onlyLow]));

  return (
    <View style={ui.screen}>
      <View style={{ padding: space(4), paddingBottom: space(1) }}>
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          <View style={[ui.input, { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 0 }]}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Buscar por nome, SKU ou código"
              placeholderTextColor="#9AA4AC"
              style={{ flex: 1, paddingVertical: space(3), marginLeft: 8, fontSize: 17, color: colors.ink }}
            />
          </View>
          <Pressable
            accessibilityLabel="Novo material"
            onPress={() => nav.navigate('MaterialForm')}
            style={{ width: 48, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="add" size={26} color="#fff" />
          </Pressable>
        </View>
        <View style={{ marginTop: space(3) }}>
          <Chips
            options={[
              { value: '__all', label: 'Todos' },
              { value: '__low', label: '⚠ Abaixo do mínimo' },
              ...data.cats.map((c) => ({ value: c, label: c })),
            ]}
            value={onlyLow ? '__low' : cat}
            onChange={(v) => {
              if (v === '__low') {
                setOnlyLow(!onlyLow);
                setCat('__all');
              } else {
                setOnlyLow(false);
                setCat(v);
              }
            }}
          />
        </View>
      </View>
      <FlatList
        data={data.items}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10) }}
        ListEmptyComponent={<Empty icon="cube-outline" text="Nenhum material encontrado." />}
        renderItem={({ item: m }) => {
          const low = m.quantity <= m.min_stock;
          const pct = m.max_stock ? Math.min(1, m.quantity / m.max_stock) : Math.min(1, m.quantity / Math.max(1, m.min_stock * 3));
          return (
            <Pressable onPress={() => nav.navigate('MaterialDetail', { id: m.id })} style={({ pressed }) => [ui.card, { padding: space(3.5) }, pressed && { opacity: 0.85 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', fontSize: 17, color: colors.ink }} numberOfLines={1}>
                    {m.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 14, marginTop: 2 }}>
                    {m.sku} · {m.location_code ?? 'sem endereço'} · {m.category ?? '—'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontWeight: '800', fontSize: 20, color: low ? colors.danger : colors.ink }}>{fmtQty(m.quantity)}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>
                    {m.unit} · mín {fmtQty(m.min_stock)}
                  </Text>
                </View>
              </View>
              <View style={[ui.barTrack, { marginTop: space(2.5), height: 5 }]}>
                <View style={{ height: 5, width: `${pct * 100}%`, backgroundColor: low ? colors.danger : colors.primary }} />
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
