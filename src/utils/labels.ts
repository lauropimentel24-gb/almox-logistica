import { colors } from '../theme';
import type { AppointmentStatus, MovementType, Priority, RequisitionStatus } from '../db/types';

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  ENTRADA: 'Entrada',
  SAIDA: 'Saída',
  TRANSFERENCIA: 'Transferência',
  AJUSTE: 'Ajuste de inventário',
};

export const MOVEMENT_COLOR: Record<MovementType, string> = {
  ENTRADA: colors.ok,
  SAIDA: colors.danger,
  TRANSFERENCIA: colors.info,
  AJUSTE: colors.accent,
};

export const REQ_STATUS: Record<RequisitionStatus, { label: string; color: string; bg: string }> = {
  PENDENTE: { label: 'Pendente', color: '#8A6100', bg: colors.accentSoft },
  APROVADA: { label: 'Aprovada', color: colors.info, bg: colors.infoSoft },
  ATENDIDA: { label: 'Atendida', color: colors.ok, bg: colors.okSoft },
  REJEITADA: { label: 'Rejeitada', color: colors.danger, bg: colors.dangerSoft },
  CANCELADA: { label: 'Cancelada', color: colors.muted, bg: '#ECEEEC' },
};

export const PRIORITY: Record<Priority, { label: string; color: string }> = {
  BAIXA: { label: 'Baixa', color: colors.muted },
  NORMAL: { label: 'Normal', color: colors.info },
  ALTA: { label: 'Alta', color: '#B76E00' },
  URGENTE: { label: 'Urgente', color: colors.danger },
};

export const APPT_STATUS: Record<AppointmentStatus, { label: string; color: string; bg: string }> = {
  AGENDADO: { label: 'Agendado', color: colors.info, bg: colors.infoSoft },
  CHEGOU: { label: 'Na portaria', color: '#8A6100', bg: colors.accentSoft },
  EM_DOCA: { label: 'Em doca', color: colors.primary, bg: colors.primarySoft },
  CONCLUIDO: { label: 'Concluído', color: colors.ok, bg: colors.okSoft },
  NAO_COMPARECEU: { label: 'Não compareceu', color: colors.danger, bg: colors.dangerSoft },
  CANCELADO: { label: 'Cancelado', color: colors.muted, bg: '#ECEEEC' },
};

export const UNITS = ['UN', 'PC', 'PR', 'CX', 'KG', 'M', 'L', 'RL', 'BR', 'GL', 'RM', 'PCT'];
