import { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { fonts } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';

// A reusable green button.
// Props:
//   label    - the text shown on the button
//   onPress  - function to run when tapped
//   disabled - if true, button is faded and not tappable
export default function PrimaryButton({ label, onPress, disabled }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
    >
      <Text style={[styles.buttonText, disabled && styles.buttonTextDisabled]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  button: {
    backgroundColor: colors.green,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  buttonDisabled: {
    backgroundColor: colors.greenSub,
    opacity: 0.7,
  },
  buttonText: {
    fontSize: 16,
    fontFamily: fonts.bodySemiBold,
    // Sits on the bright green accent → dark in both themes.
    color: colors.onGreen,
  },
  buttonTextDisabled: {
    color: colors.ink3,
  },
});
