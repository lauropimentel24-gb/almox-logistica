import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Button, Card, Chips, Field, Muted, Screen } from '../components/ui';
import { Picker } from '../components/Picker';
import { findMaterialByCode, getBalances, getMaterial, listLocations, listMaterials, registerMovement } from '../db/repo';
import type { MovementType } from '../db/types';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { fmtQty, parseNum } from '../utils/format';
import { attempt } from '../utils/hooks';
import { MOVEMENT_LABEL } from '../utils/labels';
import { scanBus } from '../utils/scanBus';

const TYPES: { value: MovementType; label: string }[] = [
  { value: 'ENTRADA', label: 'Entrada' },
  { value: 'SAIDA', label: 'Saída' },
  { value: 'TRANSFERENCIA', label: 'Transferência' },
];

export default function MovementScreen({ route, navigation }: ScreenProps<'Movement'>) {
  const [type, setType] = useState<MovementType>(route.params.type);
  const [materialId, setMaterialId] = useState<string | null>(route.params.materialId ?? null);
  const [origin, setFrom] = useState<string | null>();
  const [destination, setTo] = useState<string | null>();
  const [qty, setQty] = useState('');
  const [document, setDocument] = useState('');
  const [reason, setReason] = useState('');

  const materials = useMemo(() => listMaterials(), []);
  const locations = useMemo(() => listLocations(), []);
  const material = materialId ? getMaterial(materialId) : null;
  const balances = materialId ? getBalances(materialId) : [];

  useEffect(() => {
    navigation.setOptions({ title: MOVEMENT_LABEL[type] });
  }, [type, navigation]);

  const stocked = balances.filter((b) => b.quantity > 0);
  const preferred = stocked.find((b) => b.location_id === material?.default_location_id) ?? stocked[0];
  const from = origin === undefined ? preferred?.location_id ?? null : origin;
  const to = destination === undefined ? (type === 'TRANSFERENCIA' ? null : material?.default_location_id ?? null) : destination;
  const resetLocations = () => {
    setFrom(undefined);
    setTo(undefined);
  };
  const chooseMaterial = (id: string | null) => {
    setMaterialId(id);
    resetLocations();
  };

  const scan = () => {
    scanBus.listen((code) => {
      const m = findMaterialByCode(code);
      if (m) chooseMaterial(m.id);
      else Alert.alert('Não encontrado', `Nenhum material com o código ${code}.`);
    });
    navigation.navigate('Scanner', { mode: 'pick' });
  };

  const save = () => {
    if (!materialId) return Alert.alert('Atenção', 'Selecione o material.');
    const q = parseNum(qty);
    const ok = attempt(() =>
      registerMovement({
        material_id: materialId,
        type,
        quantity: q,
        from_location_id: type === 'ENTRADA' ? null : from,
        to_location_id: type === 'SAIDA' ? null : to,
        document,
        reason,
      }),
    );
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const after = getMaterial(materialId);
      const warn = after && after.quantity <= after.min_stock ? `\n\n⚠ Saldo (${fmtQty(after.quantity)}) está abaixo do mínimo (${fmtQty(after.min_stock)}).` : '';
      Alert.alert('Registrado', `${MOVEMENT_LABEL[type]} de ${fmtQty(q)} ${material?.unit} registrada.${warn}`, [
        { text: 'Nova', onPress: () => { setQty(''); setDocument(''); setReason(''); resetLocations(); } },
        { text: 'Concluir', onPress: () => navigation.goBack() },
      ]);
    }
  };

  const locOpts = locations.map((l) => {
    const b = balances.find((x) => x.location_id === l.id);
    return { value: l.id, label: l.code, sub: b ? `Saldo aqui: ${fmtQty(b.quantity)} ${material?.unit ?? ''}` : `Rua ${l.street} · Prat. ${l.shelf} · Pos. ${l.position}` };
  });
  const fromOpts = locOpts.filter((o) => balances.some((b) => b.location_id === o.value && b.quantity > 0));

  return (
    <Screen>
      <Chips options={TYPES} value={type} onChange={(v) => { setType(v); resetLocations(); }} />
      <Picker
        label="Material"
        value={materialId}
        onChange={chooseMaterial}
        onScan={scan}
        options={materials.map((m) => ({ value: m.id, label: m.name, sub: `${m.sku} · saldo ${fmtQty(m.quantity)} ${m.unit}` }))}
      />
      {material && (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
          <Text style={{ fontWeight: '700', color: colors.primaryDark }}>
            Saldo atual: {fmtQty(material.quantity)} {material.unit}
          </Text>
          <Muted>
            Mínimo {fmtQty(material.min_stock)} · endereço padrão {material.location_code ?? '—'}
          </Muted>
        </Card>
      )}
      {type !== 'ENTRADA' && (
        <Picker label="Endereço de origem" value={from} onChange={setFrom} options={fromOpts} placeholder={material ? 'Sem saldo em nenhum endereço' : 'Selecione o material'} />
      )}
      {type !== 'SAIDA' && <Picker label="Endereço de destino" value={to} onChange={setTo} options={locOpts} />}
      <Field label={`Quantidade${material ? ` (${material.unit})` : ''}`} value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="0" />
      <Field
        label={type === 'ENTRADA' ? 'Documento (NF, pedido)' : 'Documento (OS, requisição)'}
        value={document}
        onChangeText={setDocument}
        placeholder={type === 'ENTRADA' ? 'NF 12345' : 'OS 778'}
      />
      <Field label={type === 'SAIDA' ? 'Destino / motivo' : 'Observação'} value={reason} onChangeText={setReason} placeholder={type === 'SAIDA' ? 'Manutenção, produção…' : ''} />
      <Button title={`Registrar ${MOVEMENT_LABEL[type].toLowerCase()}`} icon="checkmark-circle" onPress={save} style={{ marginTop: space(2) }} />
    </Screen>
  );
}
