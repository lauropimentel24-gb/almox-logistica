import React, { useEffect, useState } from 'react';
import { Button, Chips, Field, Row, Screen } from '../components/ui';
import { Picker } from '../components/Picker';
import { getMaterial, listLocations, saveMaterial } from '../db/repo';
import type { ScreenProps } from '../navigation/types';
import { space } from '../theme';
import { parseNum } from '../utils/format';
import { attempt } from '../utils/hooks';
import { UNITS } from '../utils/labels';
import { scanBus } from '../utils/scanBus';

export default function MaterialFormScreen({ route, navigation }: ScreenProps<'MaterialForm'>) {
  const id = route.params?.id;
  const existing = id ? getMaterial(id) : null;
  const [sku, setSku] = useState(existing?.sku ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [unit, setUnit] = useState(existing?.unit ?? 'UN');
  const [barcode, setBarcode] = useState(existing?.barcode ?? route.params?.barcode ?? '');
  const [loc, setLoc] = useState<string | null>(existing?.default_location_id ?? null);
  const [min, setMin] = useState(existing ? String(existing.min_stock) : '');
  const [max, setMax] = useState(existing?.max_stock != null ? String(existing.max_stock) : '');
  const [cost, setCost] = useState(existing ? String(existing.unit_cost).replace('.', ',') : '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const locations = listLocations();

  useEffect(() => {
    navigation.setOptions({ title: id ? 'Editar material' : 'Novo material' });
  }, [navigation, id]);

  const save = () => {
    let newId = id;
    const ok = attempt(() => {
      newId = saveMaterial({
        id,
        sku,
        name,
        category: category || null,
        unit,
        barcode: barcode || null,
        default_location_id: loc,
        min_stock: min ? parseNum(min) : 0,
        max_stock: max ? parseNum(max) : null,
        unit_cost: cost ? parseNum(cost) : 0,
        description: description || null,
      });
    });
    if (ok) {
      if (id) navigation.goBack();
      else navigation.replace('MaterialDetail', { id: newId! });
    }
  };

  return (
    <Screen>
      <Field label="SKU / código interno *" value={sku} onChangeText={setSku} autoCapitalize="characters" placeholder="ex.: EPI-010" />
      <Field label="Descrição *" value={name} onChangeText={setName} placeholder="ex.: Luva nitrílica tam. G" />
      <Field label="Código de barras / QR" value={barcode} onChangeText={setBarcode} placeholder="EAN, QR ou etiqueta" />
      <Button
        title="Ler código pela câmera"
        icon="barcode-outline"
        variant="secondary"
        small
        style={{ marginTop: -space(1), marginBottom: space(3) }}
        onPress={() => {
          scanBus.listen((c) => setBarcode(c));
          navigation.navigate('Scanner', { mode: 'pick' });
        }}
      />
      <Field label="Categoria" value={category} onChangeText={setCategory} placeholder="EPI, Elétrico, Embalagem…" />
      <Chips label="Unidade" value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u, label: u }))} />
      <Picker
        label="Endereço padrão (rua-prateleira-posição)"
        value={loc}
        allowClear
        onChange={setLoc}
        options={locations.map((l) => ({ value: l.id, label: l.code, sub: `Rua ${l.street} · Prateleira ${l.shelf} · Posição ${l.position}` }))}
      />
      <Row style={{ gap: space(2) }}>
        <Field label="Estoque mínimo" value={min} onChangeText={setMin} keyboardType="decimal-pad" containerStyle={{ flex: 1 }} />
        <Field label="Estoque máximo" value={max} onChangeText={setMax} keyboardType="decimal-pad" containerStyle={{ flex: 1 }} />
      </Row>
      <Field label="Custo unitário (R$)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
      <Field label="Observações" value={description} onChangeText={setDescription} multiline />
      <Button title="Salvar" icon="checkmark" onPress={save} />
    </Screen>
  );
}
