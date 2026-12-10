import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, font, radius, space } from '../theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true, padded = true }: { children: React.ReactNode; scroll?: boolean; padded?: boolean }) {
  if (!scroll) return <View style={[styles.screen, padded && styles.padded]}>{children}</View>;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[padded && styles.padded, { paddingBottom: space(10) }]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <Text style={styles.title}>{children}</Text>
      {right}
    </View>
  );
}

export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'accent';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: BtnVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  small?: boolean;
}) {
  const bg = {
    primary: colors.primary,
    secondary: colors.primarySoft,
    danger: colors.danger,
    ghost: 'transparent',
    accent: colors.accent,
  }[variant];
  const fg = { primary: '#fff', secondary: colors.primaryDark, danger: '#fff', ghost: colors.primary, accent: colors.ink }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === 'ghost' && { borderWidth: 1, borderColor: colors.line },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} style={{ marginRight: 6 }} />}
          <Text style={[styles.btnText, small && { fontSize: font.small }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, error, containerStyle, ...props }: TextInputProps & { label: string; hint?: string; error?: string; containerStyle?: ViewStyle }) {
  return (
    <View style={[{ marginBottom: space(3) }, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#9AA4AC" style={[styles.input, props.multiline && { minHeight: 72, textAlignVertical: 'top' }, error ? { borderColor: colors.danger } : null]} {...props} />
      {hint && !error && <Text style={styles.hint}>{hint}</Text>}
      {error && <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text>}
    </View>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <View style={{ marginBottom: space(3) }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={styles.chipsWrap}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && { color: '#fff' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function Empty({ icon = 'file-tray-outline', text }: { icon?: IconName; text: string }) {
  return (
    <View style={{ alignItems: 'center', padding: space(10) }}>
      <Ionicons name={icon} size={42} color={colors.line} />
      <Muted style={{ marginTop: space(2), textAlign: 'center' }}>{text}</Muted>
    </View>
  );
}

export function Stat({ label, value, icon, tone = 'primary', onPress }: { label: string; value: string; icon: IconName; tone?: 'primary' | 'danger' | 'accent' | 'ok' | 'info'; onPress?: () => void }) {
  const toneColor = { primary: colors.primary, danger: colors.danger, accent: '#B76E00', ok: colors.ok, info: colors.info }[tone];
  const toneBg = { primary: colors.primarySoft, danger: colors.dangerSoft, accent: colors.accentSoft, ok: colors.okSoft, info: colors.infoSoft }[tone];
  return (
    <Card style={styles.stat} onPress={onPress}>
      <View style={[styles.statIcon, { backgroundColor: toneBg }]}>
        <Ionicons name={icon} size={18} color={toneColor} />
      </View>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
}

export function ListItem({
  title,
  subtitle,
  right,
  onPress,
  icon,
  iconColor = colors.primary,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  icon?: IconName;
  iconColor?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: '#F7F8F6' }]}>
      {icon && <Ionicons name={icon} size={22} color={iconColor} style={{ marginRight: space(3) }} />}
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.listSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && !right && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

export function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <View style={{ marginTop: space(5) }}>
      <View style={styles.titleRow}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Barra de progresso simples, usada em ocupação e estoque. */
export function Bar({ value, max, color = colors.primary }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${pct * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  padded: { padding: space(4) },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space(4),
    marginBottom: space(3),
    borderWidth: 1,
    borderColor: colors.line,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space(2) },
  title: { fontSize: font.h1, fontWeight: '800', color: colors.ink },
  sectionTitle: { fontSize: font.h2, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: font.small },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space(3.5),
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    minHeight: 54,
  },
  btnSmall: { paddingVertical: space(2.5), paddingHorizontal: space(3), minHeight: 44 },
  btnText: { fontWeight: '700', fontSize: font.body },
  label: { fontSize: font.small, fontWeight: '600', color: colors.ink, marginBottom: space(1.5) },
  hint: { fontSize: font.tiny, color: colors.muted, marginTop: space(1) },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    paddingVertical: space(3),
    fontSize: font.body,
    color: colors.ink,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2.5),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: font.small, color: colors.ink, fontWeight: '600' },
  badge: { paddingHorizontal: space(2), paddingVertical: 3, borderRadius: radius.sm, alignSelf: 'flex-start' },
  badgeText: { fontSize: font.tiny, fontWeight: '700' },
  stat: { flex: 1, minWidth: '46%', marginBottom: space(3), padding: space(3.5) },
  statIcon: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: space(2) },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.ink },
  statLabel: { fontSize: font.small, color: colors.muted, marginTop: 2 },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space(3.5),
    paddingHorizontal: space(4),
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  listTitle: { fontSize: font.body, fontWeight: '600', color: colors.ink },
  listSub: { fontSize: font.small, color: colors.muted, marginTop: 2 },
  barTrack: { height: 8, backgroundColor: '#E8EBE9', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
});
