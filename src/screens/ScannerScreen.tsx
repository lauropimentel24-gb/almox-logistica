import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { Button, Muted } from '../components/ui';
import { findMaterialByCode } from '../db/repo';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';
import { scanBus } from '../utils/scanBus';

export default function ScannerScreen({ route, navigation }: ScreenProps<'Scanner'>) {
  const mode = route.params.mode;
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const handled = useRef(false);

  const handleCode = (code: string) => {
    if (handled.current || !code) return;
    handled.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (mode === 'pick') {
      navigation.goBack();
      scanBus.emit(code);
      return;
    }
    const m = findMaterialByCode(code);
    if (m) {
      navigation.replace('MaterialDetail', { id: m.id });
    } else {
      Alert.alert('Código não cadastrado', `Nenhum material com o código\n${code}`, [
        { text: 'Ler outro', onPress: () => (handled.current = false) },
        { text: 'Cadastrar', onPress: () => navigation.replace('MaterialForm', { barcode: code }) },
      ]);
    }
  };

  const onScanned = (r: BarcodeScanningResult) => handleCode(r.data);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {!permission ? null : !permission.granted ? (
        <View style={styles.center}>
          <Ionicons name="camera-outline" size={48} color="#fff" />
          <Text style={styles.white}>Precisamos da câmera para ler códigos de barras e QR.</Text>
          <Button title="Permitir câmera" onPress={requestPermission} style={{ marginTop: space(4) }} />
        </View>
      ) : (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr', 'upc_a', 'upc_e', 'itf14', 'datamatrix'] }}
          onBarcodeScanned={onScanned}
        />
      )}

      {permission?.granted && (
        <View pointerEvents="none" style={styles.overlay}>
          <View style={styles.frame} />
          <Text style={[styles.white, { marginTop: space(4) }]}>Aponte para o código de barras ou QR</Text>
        </View>
      )}

      <View style={styles.bottom}>
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          <TextInput
            value={manual}
            onChangeText={setManual}
            placeholder="Digitar código ou SKU"
            placeholderTextColor="#9AA4AC"
            autoCapitalize="characters"
            onSubmitEditing={() => handleCode(manual)}
            style={styles.input}
          />
          <Button title="OK" small onPress={() => handleCode(manual)} />
        </View>
        {permission?.granted && (
          <Button
            title={torch ? 'Desligar lanterna' : 'Lanterna'}
            icon={torch ? 'flashlight' : 'flashlight-outline'}
            variant="ghost"
            small
            style={{ marginTop: space(2), borderColor: '#555' }}
            onPress={() => setTorch(!torch)}
          />
        )}
        <Muted style={{ color: '#aaa', textAlign: 'center', marginTop: space(2) }}>
          {mode === 'pick' ? 'O código lido será usado no formulário.' : 'Ao ler, abre o material ou oferece o cadastro.'}
        </Muted>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  white: { color: '#fff', textAlign: 'center', fontSize: 17, marginTop: space(3) },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 260, height: 170, borderWidth: 3, borderColor: colors.accent, borderRadius: 16 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space(4), paddingBottom: space(8), backgroundColor: 'rgba(0,0,0,0.65)' },
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: space(3), fontSize: 17, minHeight: 36 },
});
