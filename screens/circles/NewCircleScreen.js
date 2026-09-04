import { useMemo, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode as decodeBase64 } from 'base64-arraybuffer';
import WizardHeader from '../../components/WizardHeader';
import PrimaryButton from '../../components/PrimaryButton';
import Reveal from '../../components/Reveal';
import { useNewCircle } from './NewCircleContext';
import { supabase } from '../../lib/supabase';
import { useTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/fonts';

const MAX_NAME = 30;

// Read the picked image and upload it to the circle-avatars bucket.
// Returns the public URL of the uploaded file.
async function uploadCircleAvatar(localUri, userId) {
  // Figure out the file extension (default to jpg)
  const match = /\.(\w+)(?:\?.*)?$/.exec(localUri);
  const rawExt = (match ? match[1] : 'jpg').toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const contentType = `image/${ext === 'jpg' ? 'jpeg' : ext}`;

  // Read the local file as base64, then decode to an ArrayBuffer for upload.
  const base64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: 'base64',
  });
  const arrayBuffer = decodeBase64(base64);

  // File path inside the bucket: <userId>/<timestamp>.<ext>
  const fileName = `${userId}/${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('circle-avatars')
    .upload(fileName, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (uploadErr) throw uploadErr;

  const { data } = supabase.storage
    .from('circle-avatars')
    .getPublicUrl(fileName);

  return data.publicUrl;
}

export default function NewCircleScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draft, update } = useNewCircle();
  const [name, setName] = useState(draft.name);
  const [uploading, setUploading] = useState(false);
  const canContinue = name.trim().length > 0 && !uploading;

  const handlePickAvatar = async () => {
    if (uploading) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Permission needed',
        'We need access to your photos to set a circle avatar.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const localUri = result.assets[0].uri;
    // Show preview immediately while we upload
    update({ avatarUri: localUri, avatarUrl: null });
    setUploading(true);

    try {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData?.user) {
        throw new Error('Please sign in again to upload.');
      }

      const publicUrl = await uploadCircleAvatar(localUri, userData.user.id);
      update({ avatarUrl: publicUrl });
    } catch (e) {
      console.error('Avatar upload failed:', e);
      Alert.alert(
        'Upload failed',
        e?.message || 'Could not upload the avatar. Please try again.'
      );
      update({ avatarUri: null, avatarUrl: null });
    } finally {
      setUploading(false);
    }
  };

  const handleContinue = () => {
    update({ name: name.trim() });
    navigation.navigate('ContributionAmount');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <WizardHeader title="New Circle" step={1} totalSteps={3} />

        <Reveal index={0}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Circle Identity</Text>
            <Text style={styles.subtitle}>
              Give your contribution circle a name people will recognise
            </Text>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.formRow}>
            <TouchableOpacity
              onPress={handlePickAvatar}
              activeOpacity={0.8}
              style={styles.avatar}
              disabled={uploading}
              accessibilityRole="button"
              accessibilityLabel="Choose circle avatar"
            >
              {draft.avatarUri ? (
                <Image source={{ uri: draft.avatarUri }} style={styles.avatarImage} />
              ) : (
                <Feather name="image" size={32} color={colors.ink3} />
              )}
              {uploading && (
                <View style={styles.avatarOverlay}>
                  <ActivityIndicator size="small" color="#fff" />
                </View>
              )}
              <View style={styles.avatarBadge}>
                <Feather name="camera" size={14} color={colors.onGreen} />
              </View>
            </TouchableOpacity>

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
        </Reveal>

        <View style={styles.cta}>
          <PrimaryButton
            label={uploading ? 'Uploading avatar...' : 'Continue'}
            onPress={handleContinue}
            disabled={!canContinue}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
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
    borderWidth: colors.hairline,
    borderColor: colors.borderS,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    borderWidth: colors.hairline,
    borderColor: colors.green,
    justifyContent: 'center',
  },
  input: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.ink,
    padding: 0,
  },

  cta: { flex: 1, justifyContent: 'flex-end', paddingBottom: 24 },
});
