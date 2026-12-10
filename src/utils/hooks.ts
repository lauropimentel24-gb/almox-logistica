import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BusinessError } from '../db/repo';

/** Recarrega os dados (síncronos, SQLite local) sempre que a tela ganha foco. */
export function useFocusData<T>(load: () => T, deps: unknown[] = []): [T, () => void] {
  const [data, setData] = useState<T>(() => load());
  const reload = useCallback(() => setData(load()), deps); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(reload);
  return [data, reload];
}

/** Executa uma ação mostrando erros de negócio em alerta. Retorna true se deu certo. */
export function attempt(fn: () => void): boolean {
  try {
    fn();
    return true;
  } catch (e) {
    const msg = e instanceof BusinessError ? e.message : `Erro inesperado: ${(e as Error).message}`;
    Alert.alert('Atenção', msg);
    return false;
  }
}
