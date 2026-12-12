import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppointmentType, MovementType } from '../db/types';

export type RootStackParamList = {
  Tabs: undefined;
  Painel: undefined;
  Tutorial: undefined;
  MaterialForm: { id?: string; barcode?: string } | undefined;
  MaterialDetail: { id: string };
  Movement: { type: MovementType; materialId?: string };
  Scanner: { mode: 'lookup' | 'pick' };
  Requisitions: undefined;
  RequisitionForm: undefined;
  RequisitionDetail: { id: string };
  AppointmentForm: { id?: string; date?: string; type?: AppointmentType } | undefined;
  AppointmentDetail: { id: string };
  Inventories: undefined;
  InventoryCount: { id: string };
  Alerts: undefined;
  History: undefined;
  Locations: undefined;
  Docks: undefined;
};

export type TabParamList = {
  Inicio: undefined;
  Materiais: undefined;
  Escanear: undefined;
  Agenda: undefined;
  Mais: undefined;
};

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

declare global {
  namespace ReactNavigation {
    // A extensão global permite a tipagem das rotas por declaração mesclada.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
