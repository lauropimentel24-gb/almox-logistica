import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, space } from '../theme';
import { ListItem, styles as ui } from './ui';

export interface PickerOption {
  value: string;
  label: string;
  sub?: string;
}

/** Campo de seleção com busca, aberto em modal. */
export function Picker({
  label,
  value,
  options,
  onChange,
  placeholder = 'Selecionar…',
  onScan,
  allowClear,
}: {
  label: string;
  value: string | null;
  options: PickerOption[];
  onChange: (v: string | null) => void;
  placeholder?: string;
  onScan?: () => void;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s) || (o.sub ?? '').toLowerCase().includes(s));
  }, [q, options]);

  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={ui.label}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <Pressable onPress={() => setOpen(true)} style={[ui.input, { flex: 1, flexDirection: 'row', alignItems: 'center' }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: current ? colors.ink : '#9AA4AC', fontSize: 17 }} numberOfLines={1}>
              {current ? current.label : placeholder}
            </Text>
            {current?.sub ? (
              <Text style={{ color: colors.muted, fontSize: 14 }} numberOfLines={1}>
                {current.sub}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-down" size={18} color={colors.muted} />
        </Pressable>
        {onScan && (
          <Pressable
            accessibilityLabel="Ler código"
            onPress={onScan}
            style={[ui.input, { width: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }]}
          >
            <Ionicons name="barcode-outline" size={24} color={colors.primary} />
          </Pressable>
        )}
      </View>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: space(3), gap: space(2) }}>
            <Pressable onPress={() => setOpen(false)} hitSlop={10}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </Pressable>
            <TextInput
              autoFocus
              placeholder={`Buscar ${label.toLowerCase()}`}
              value={q}
              onChangeText={setQ}
              style={[ui.input, { flex: 1 }]}
              placeholderTextColor="#9AA4AC"
            />
          </View>
          {allowClear && (
            <ListItem
              title="(nenhum)"
              icon="remove-circle-outline"
              iconColor={colors.muted}
              onPress={() => {
                onChange(null);
                setOpen(false);
              }}
            />
          )}
          <FlatList
            data={filtered}
            keyExtractor={(o) => o.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <ListItem
                title={item.label}
                subtitle={item.sub}
                icon={item.value === value ? 'checkmark-circle' : 'ellipse-outline'}
                iconColor={item.value === value ? colors.primary : colors.line}
                onPress={() => {
                  onChange(item.value);
                  setOpen(false);
                  setQ('');
                }}
              />
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
