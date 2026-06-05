// Reusable branded confirmation modal used for high-stakes actions like
// making a contribution or disbursing a round. Replaces the plain
// Alert.alert system dialog with a designed card that carries the
// UniPurse brand.

import { useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

export default function PremiumConfirmModal({
  visible,
  onDismiss,
  iconName = 'send',
  iconBg,
  iconColor,
  title,
  subtitle,
  rows = [],              // [{ label, value, emphasis?: boolean }]
  confirmLabel = 'Confirm',
  confirmTone = 'primary', // 'primary' (green) | 'danger' (black)
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const resolvedIconBg = iconBg || 'rgba(116, 255, 94, 0.18)';
  const resolvedIconColor = iconColor || colors.posText;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={loading ? undefined : onDismiss}
      statusBarTranslucent
    >
      <Pressable
        style={styles.backdrop}
        onPress={loading ? undefined : onDismiss}
      >
        <Pressable style={styles.card} onPress={() => {}}>
          {/* Brand header — UniPurse logo + wordmark */}
          <View style={styles.brandRow}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoMark}
              resizeMode="contain"
            />
            <Text style={styles.brandWord}>UniPurse</Text>
          </View>

          {/* Action icon — visually frames what's about to happen */}
          <View style={[styles.actionIcon, { backgroundColor: resolvedIconBg }]}>
            <Feather name={iconName} size={24} color={resolvedIconColor} />
          </View>

          {/* Title + optional subtitle */}
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

          {/* Detail rows — label/value pairs in a soft-grey block */}
          {rows.length > 0 && (
            <View style={styles.rowsBox}>
              {rows.map((r, i) => (
                <View
                  key={i}
                  style={[
                    styles.row,
                    i < rows.length - 1 && styles.rowBorder,
                  ]}
                >
                  <Text style={styles.rowLabel}>{r.label}</Text>
                  <Text
                    style={[
                      styles.rowValue,
                      r.emphasis && styles.rowValueEmph,
                    ]}
                  >
                    {r.value}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Cancel + Confirm */}
          <View style={styles.buttonRow}>
            <Pressable
              onPress={onDismiss}
              disabled={loading}
              style={({ pressed }) => [
                styles.btn,
                styles.btnSecondary,
                pressed && { opacity: 0.85 },
                loading && { opacity: 0.5 },
              ]}
            >
              <Text style={styles.btnSecondaryText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              disabled={loading}
              style={({ pressed }) => [
                styles.btn,
                confirmTone === 'danger' ? styles.btnDanger : styles.btnPrimary,
                pressed && { opacity: 0.85 },
              ]}
            >
              {loading ? (
                <ActivityIndicator
                  color={confirmTone === 'danger' ? '#fff' : colors.onGreen}
                  size="small"
                />
              ) : (
                <Text
                  style={[
                    styles.btnText,
                    confirmTone === 'danger'
                      ? { color: '#fff' }
                      : { color: colors.onGreen },
                  ]}
                >
                  {confirmLabel}
                </Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    marginBottom: 20,
  },
  logoMark: {
    width: 28,
    height: 28,
  },
  brandWord: {
    fontFamily: fonts.heading,
    fontSize: 14,
    color: colors.ink2,
    letterSpacing: -0.3,
  },

  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },

  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
  },

  rowsBox: {
    backgroundColor: colors.elev,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(0, 0, 0, 0.08)',
  },
  rowLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink3,
  },
  rowValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  rowValueEmph: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.posText,
    letterSpacing: -0.3,
  },

  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondary: {
    backgroundColor: colors.elev,
  },
  btnSecondaryText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink,
  },
  btnPrimary: {
    backgroundColor: colors.green,
  },
  btnDanger: {
    backgroundColor: '#000',
  },
  btnText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
  },
});
