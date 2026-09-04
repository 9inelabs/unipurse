import { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';
import { supabase } from '../lib/supabase';
import Reveal from '../components/Reveal';

export default function AddProfilePictureScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [photoUri, setPhotoUri] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(null);

  // TODO: pull from real user state later. For now, hardcoded placeholder.
  const initials = 'FR';

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Camera access needed',
        'Please allow camera access in your phone settings to take a photo.'
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) {
      setPhotoUri(result.assets[0].uri);
      if (error) setError(null);
    }
  };

  const chooseFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Photo access needed',
        'Please allow photo library access in your phone settings.'
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) {
      setPhotoUri(result.assets[0].uri);
      if (error) setError(null);
    }
  };

  // Upload selected photo to Supabase Storage, save URL to profile
  const handleContinue = async () => {
    // If no photo selected, skip upload and just continue
    if (!photoUri) {
      navigation.navigate('LinkBank');
      return;
    }

    setError(null);
    setIsUploading(true);

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      setIsUploading(false);
      setError('Session expired. Please sign in again.');
      return;
    }

    try {
      // Read the local image file as base64
      const base64 = await FileSystem.readAsStringAsync(photoUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      // Convert base64 → ArrayBuffer (what Supabase Storage accepts)
      const arrayBuffer = decode(base64);

      // Upload to: avatars/{user_id}/profile.jpg
      // upsert: true means re-uploading overwrites the existing file
      const filePath = `${user.id}/profile.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        setIsUploading(false);
        setError(uploadError.message || 'Could not upload photo. Try again.');
        return;
      }

      // Get the permanent public URL for the uploaded photo
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      // Append a cache-buster so the image refreshes even if URL is the same
      const photoUrl = `${publicUrl}?t=${Date.now()}`;

      // Save the URL to the user's profile
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ profile_photo_url: photoUrl })
        .eq('id', user.id);

      setIsUploading(false);

      if (updateError) {
        setError(updateError.message || 'Could not save photo URL.');
        return;
      }

      navigation.navigate('LinkBank');
    } catch (e) {
      setIsUploading(false);
      setError('Could not process photo. Try a different image.');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Reveal index={0}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
              disabled={isUploading}
            >
              <Text style={styles.backArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.stepText}>STEP 4 OF 5</Text>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View style={styles.progressRow}>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>04</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={styles.progressBarFill} />
            </View>
          </View>
        </Reveal>

        <Reveal index={2}>
          <Text style={styles.title}>Add a profile photo</Text>
          <Text style={styles.subtitle}>
            Help group members recognise you. You can change it any time.
          </Text>
        </Reveal>

        <Reveal index={3}>
          <View style={styles.avatarWrap}>
            <View style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                )}
              </View>
            </View>
            <Pressable
              style={styles.cameraBadge}
              onPress={takePhoto}
              hitSlop={8}
              disabled={isUploading}
            >
              <Feather name="camera" size={18} color={colors.onGreen} />
            </Pressable>
          </View>
        </Reveal>

        <Reveal index={4}>
          <Pressable style={styles.optionCard} onPress={takePhoto} disabled={isUploading}>
            <View style={styles.optionIconBox}>
              <Feather name="camera" size={22} color={colors.ink} />
            </View>
            <View style={styles.optionTextWrap}>
              <Text style={styles.optionTitle}>Take a photo</Text>
              <Text style={styles.optionSubtitle}>Use your camera right now</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.ink3} />
          </Pressable>
        </Reveal>

        <Reveal index={5}>
          <Pressable
            style={[styles.optionCard, { marginTop: 10 }]}
            onPress={chooseFromGallery}
            disabled={isUploading}
          >
            <View style={styles.optionIconBox}>
              <Feather name="image" size={22} color={colors.ink} />
            </View>
            <View style={styles.optionTextWrap}>
              <Text style={styles.optionTitle}>Choose from gallery</Text>
              <Text style={styles.optionSubtitle}>Pick an existing photo</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.ink3} />
          </Pressable>
        </Reveal>

        {error && <Text style={styles.errorText}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={isUploading ? 'Uploading...' : photoUri ? 'Continue' : 'Skip for now'}
          onPress={handleContinue}
          disabled={isUploading}
        />
      </View>
    </SafeAreaView>
  );
}

const AVATAR_OUTER = 150;
const AVATAR_INNER = 130;

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8 },
  footer: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: colors.ink, marginTop: -4, fontFamily: fonts.bodyMedium },
  stepText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink3, letterSpacing: 0.5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 22 },
  stepPill: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderColor: colors.greenD, backgroundColor: colors.greenSub },
  stepPillText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.greenD },
  progressBarBg: { flex: 1, height: 3, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden' },
  progressBarFill: { width: '80%', height: '100%', backgroundColor: colors.green, borderRadius: 2 },
  title: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink, letterSpacing: -1, textAlign: 'center', marginBottom: 6 },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3, lineHeight: 20, textAlign: 'center', marginBottom: 28 },
  avatarWrap: { alignSelf: 'center', marginBottom: 28, width: AVATAR_OUTER, height: AVATAR_OUTER },
  avatarRing: { width: AVATAR_OUTER, height: AVATAR_OUTER, borderRadius: AVATAR_OUTER / 2, borderWidth: 1.5, borderColor: colors.greenD, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  avatarInner: { width: AVATAR_INNER, height: AVATAR_INNER, borderRadius: AVATAR_INNER / 2, backgroundColor: colors.greenSub, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarInitials: { fontFamily: fonts.heading, fontSize: 44, color: colors.green, letterSpacing: -1 },
  avatarImage: { width: '100%', height: '100%' },
  cameraBadge: { position: 'absolute', bottom: 4, right: 4, width: 38, height: 38, borderRadius: 19, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.bg },
  optionCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  optionIconBox: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  optionTextWrap: { flex: 1 },
  optionTitle: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.ink, marginBottom: 2 },
  optionSubtitle: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.ink3 },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.red, textAlign: 'center', marginTop: 12 },
});
