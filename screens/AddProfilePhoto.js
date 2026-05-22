import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { colors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import PrimaryButton from '../components/PrimaryButton';

export default function AddProfilePictureScreen({ navigation }) {
  const [photoUri, setPhotoUri] = useState(null);

  // TODO: pull from real user state later. For now, hardcoded placeholder.
  const initials = 'FR';

  // Open the camera and save the captured photo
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
    }
  };

  // Open the photo library and save the chosen photo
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
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
          >
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.stepText}>STEP 4 OF 5</Text>
        </View>

        {/* Progress row */}
        <View style={styles.progressRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>04</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={styles.progressBarFill} />
          </View>
        </View>

        {/* Centered title block */}
        <Text style={styles.title}>Add a profile photo</Text>
        <Text style={styles.subtitle}>
          Help group members recognise you. You can change it any time.
        </Text>

        {/* Avatar hero */}
        <View style={styles.avatarWrap}>
          {/* Dashed outer ring */}
          <View style={styles.avatarRing}>
            {/* Inner green-tinted circle (or photo) */}
            <View style={styles.avatarInner}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarInitials}>{initials}</Text>
              )}
            </View>
          </View>
          {/* Camera badge (tappable) */}
          <Pressable
            style={styles.cameraBadge}
            onPress={takePhoto}
            hitSlop={8}
          >
            <Feather name="camera" size={18} color={colors.ink} />
          </Pressable>
        </View>

        {/* Option cards */}
        <Pressable style={styles.optionCard} onPress={takePhoto}>
          <View style={styles.optionIconBox}>
            <Feather name="camera" size={22} color={colors.ink} />
          </View>
          <View style={styles.optionTextWrap}>
            <Text style={styles.optionTitle}>Take a photo</Text>
            <Text style={styles.optionSubtitle}>Use your camera right now</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.ink3} />
        </Pressable>

        <Pressable
          style={[styles.optionCard, { marginTop: 10 }]}
          onPress={chooseFromGallery}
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

        {/* Spacer pushes button to the bottom */}
        <View style={{ flex: 1 }} />

        <PrimaryButton
          label="Continue"
          onPress={() => navigation.navigate('LinkBank')}
        />
      </View>
    </SafeAreaView>
  );
}

const AVATAR_OUTER = 150;
const AVATAR_INNER = 130;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 22,
    color: colors.ink,
    marginTop: -4,
    fontFamily: fonts.bodyMedium,
  },
  stepText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.ink3,
    letterSpacing: 0.5,
  },

  // Progress row
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 22,
  },
  stepPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.greenD,
    backgroundColor: colors.greenSub,
  },
  stepPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    color: colors.greenD,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    width: '80%',
    height: '100%',
    backgroundColor: colors.green,
    borderRadius: 2,
  },

  // Title (centered on this screen)
  title: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.ink,
    letterSpacing: -1,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink3,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 28,
  },

  // Avatar hero
  avatarWrap: {
    alignSelf: 'center',
    marginBottom: 28,
    width: AVATAR_OUTER,
    height: AVATAR_OUTER,
  },
  avatarRing: {
    width: AVATAR_OUTER,
    height: AVATAR_OUTER,
    borderRadius: AVATAR_OUTER / 2,
    borderWidth: 1.5,
    borderColor: colors.greenD,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInner: {
    width: AVATAR_INNER,
    height: AVATAR_INNER,
    borderRadius: AVATAR_INNER / 2,
    backgroundColor: colors.greenSub,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: fonts.heading,
    fontSize: 44,
    color: colors.green,
    letterSpacing: -1,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.bg,
  },

  // Option cards
  optionCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  optionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 2,
  },
  optionSubtitle: {
    fontFamily: fonts.bodyRegular,
    fontSize: 12,
    color: colors.ink3,
  },
});