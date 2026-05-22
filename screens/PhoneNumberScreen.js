import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { colors } from '../theme/colors';

export default function PhoneNumberScreen({ navigation }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Phone Number Screen</Text>
      <Text style={styles.subtitle}>This is where sign-up starts.</Text>

      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
        <Text style={styles.backText}>← Go back</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.ink,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 15,
    color: colors.ink2,
    textAlign: 'center',
    marginBottom: 40,
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.greenD,
  },
});