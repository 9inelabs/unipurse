// components/AvatarActionSheet.js
//
// Bottom-sheet picker for "Take photo / Choose from library / Remove photo".
// Premium feel — slides up with a backdrop fade, no OS Alert.

import { useEffect, useRef, useMemo } from 'react';
import {
  View, Text, Modal, Pressable, StyleSheet, Animated, Easing, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

export default function AvatarActionSheet({
  visible,
  hasPhoto,
  onTakePhoto,
  onPickFromLibrary,
  onRemovePhoto,
  onDismiss,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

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

  const handleClose = (action) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide,   { toValue: 60, duration: 180, useNativeDriver: true }),
    ]).start(() => {
      onDismiss();
      if (action) action();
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
          { paddingBottom: Math.max(insets.bottom, 12) + 12, transform: [{ translateY: slide }] },
        ]}
      >
        <View style={styles.handle} />
        <Text style={styles.title}>Profile photo</Text>

        <SheetRow
          icon="camera"
          label="Take photo"
          onPress={() => handleClose(onTakePhoto)}
          colors={colors}
          styles={styles}
        />
        <SheetRow
          icon="image"
          label="Choose from library"
          onPress={() => handleClose(onPickFromLibrary)}
          colors={colors}
          styles={styles}
        />
        {hasPhoto && (
          <SheetRow
            icon="trash-2"
            label="Remove photo"
            destructive
            onPress={() => handleClose(onRemovePhoto)}
            colors={colors}
            styles={styles}
          />
        )}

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

// Pure helper — receives colors/styles as props from the themed parent.
function SheetRow({ icon, label, onPress, destructive, colors, styles }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: 'rgba(0,0,0,0.04)' }]}
    >
      <View style={styles.rowIcon}>
        <Feather name={icon} size={17} color={destructive ? colors.red : colors.ink} />
      </View>
      <Text style={[styles.rowLabel, destructive && { color: colors.red }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    paddingHorizontal: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 36, height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderS,
    marginBottom: 12,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.ink3,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginLeft: 8,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 8, paddingVertical: 14,
    borderRadius: 12,
  },
  rowIcon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.elev,
    alignItems: 'center', justifyContent: 'center',
  },
  rowLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  cancelBtn: {
    marginTop: 6,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.elev,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: {
    fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2,
  },
});
