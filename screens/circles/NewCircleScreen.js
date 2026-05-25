import { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import WizardHeader from '../../components/WizardHeader';
import PrimaryButton from '../../components/PrimaryButton';
import { useNewCircle } from './NewCircleContext';
import { colors } from '../../theme/colors';
import { fonts } from '../../theme/fonts';

const MAX_NAME = 30;

export default function NewCircleScreen({ navigation }) {
  const { draft, update } = useNewCircle();
  const [name, setName] = useState(draft.name);
  const canContinue = name.trim().length > 0;

  const handlePickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      update({ avatarUri: result.assets[0].uri });
    }
  };

  const handleContinue = () => {
    update({ name: name.trim() });
    navigation.navigate('ContributionAmount');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <WizardHeader title="New Circle" step={1} totalSteps={4} />

        {/* Title + subtitle */}
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Circle Identity</Text>
          <Text style={styles.subtitle}>
            Give your contribution circle a name people will recognise
          </Text>
        </View>

        {/* Avatar + name input row */}
        <View style={styles.formRow}>
          {/* Avatar picker */}
          <TouchableOpacity
            onPress={handlePickAvatar}
            activeOpacity={0.8}
            style={styles.avatar}
            accessibilityRole="button"
            accessibilityLabel="Choose circle avatar"
          >
            {draft.avatarUri ? (
              <Image source={{ uri: draft.avatarUri }} style={styles.avatarImage} />
            ) : (
              <Feather name="image" size={32} color={colors.ink3} />
            )}
            <View style={styles.avatarBadge}>
              <Feather name="camera" size={14} color={colors.ink} />
            </View>
          </TouchableOpacity>

          {/* Name input column */}
          <View style={styles.inputColumn}>
            <View style={styles.inputLabelRow}>
              <Text style={styles.inputLabel}>Circle Name</Text>
              <Text style={styles.charCount}>
                {name.length} / {MAX_NAME}
              </Text>
            </View>

            <View style={styles.inputBox}>
              <TextInput
                value={name}
                onChangeText={(t) => setName(t.slice(0, MAX_NAME))}
                placeholder="Friends of Ella"
                placeholderTextColor={colors.ink3}
                maxLength={MAX_NAME}
                style={styles.input}
                returnKeyType="done"
              />
            </View>
          </View>
        </View>

        {/* CTA pinned to bottom */}
        <View style={styles.cta}>
          <PrimaryButton label="Continue" onPress={handleContinue} disabled={!canContinue} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },

  titleBlock: { marginTop: 35, width: '100%' },
  title: {
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.84,
  },
  subtitle: {
    marginTop: 4,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink2,
  },

  formRow: {
    marginTop: 19,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },

  avatar: {
    width: 101,
    height: 101,
    borderRadius: 16,
    backgroundColor: colors.elev,
    borderWidth: 0.5,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.green,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  inputColumn: { flex: 1, justifyContent: 'center' },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  inputLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  charCount: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.ink2,
  },

  inputBox: {
    height: 57,
    paddingHorizontal: 15,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: colors.green,
    justifyContent: 'center',
    // Soft green glow matching Figma's "Shadow Active" effect
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.49,
    shadowRadius: 5.4,
    elevation: Platform.OS === 'android' ? 4 : 0,
  },
  input: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.ink,
    padding: 0,
  },

  cta: { flex: 1, justifyContent: 'flex-end', paddingBottom: 24 },
});