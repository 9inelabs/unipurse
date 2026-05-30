// components/SelectSheet.js
//
// Reusable bottom-sheet picker. Slides up with backdrop fade, lists options,
// taps return the selected value. Used for gender + state pickers.

import { useEffect, useRef } from 'react';
import {
  View, Text, Modal, Pressable, StyleSheet, Animated, Easing, Platform, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';

export default function SelectSheet({
  visible,
  title,
  options,           // [{ value, label }]
  selectedValue,
  onSelect,
  onDismiss,
  maxHeight = '70%',
}) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(60)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(slide,   { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    } else {
      opacity.setValue(0);
      slide.setValue(60);
    }
  }, [visible, opacity, slide]);

  const handleClose = (value) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide,   { toValue: 60, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      onDismiss();
      if (value !== undefined) onSelect(value);
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => handleClose()}>
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => handleClose()} />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, 12) + 12,
            transform: [{ translateY: slide }],
            maxHeight,
          },
        ]}
      >
        <View style={styles.handle} />
        {title ? <Text style={styles.title}>{title}</Text> : null}

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 4 }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === selectedValue;
            return (
              <Pressable
                key={opt.value}
                onPress={() => handleClose(opt.value)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: 'rgba(0,0,0,0.04)' },
                ]}
              >
                <Text style={[
                  styles.rowLabel,
                  isSelected && styles.rowLabelSelected,
                ]}>
                  {opt.label}
                </Text>
                {isSelected && (
                  <Feather name="check" size={18} color={'#3aa82a'} />
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
          onPress={() => handleClose()}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    paddingHorizontal: 14,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.10, shadowRadius: 16 },
      android: { elevation: 10 },
    }),
  },
  handle: {
    alignSelf: 'center', width: 36, height: 4, borderRadius: 2,
    backgroundColor: '#d9d9d9', marginBottom: 12,
  },
  title: {
    fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink3,
    letterSpacing: 0.6, textTransform: 'uppercase',
    marginLeft: 8, marginBottom: 6,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 8, paddingVertical: 14,
    borderRadius: 10,
  },
  rowLabel: {
    fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, letterSpacing: -0.2,
  },
  rowLabelSelected: {
    fontFamily: fonts.bodyBold, color: '#3aa82a',
  },
  cancelBtn: {
    marginTop: 10, height: 50, borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 0.5, borderColor: '#ededed',
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: {
    fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2,
  },
});