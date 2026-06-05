import { useMemo } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeProvider';

// A reusable 39x39 back button matching the wizard headers.
// Props:
//   onPress - optional custom handler. Defaults to navigation.goBack().
export default function BackButton({ onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const navigation = useNavigation();
  const handlePress = onPress || (() => {
    if (navigation.canGoBack()) navigation.goBack();
  });

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      hitSlop={8}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel="Go back"
    >
      <Feather name="chevron-left" size={18} color={colors.ink} />
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  button: {
    width: 39,
    height: 39,
    backgroundColor: colors.surface,
    borderRadius: 11,
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
