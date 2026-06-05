// components/AppGate.js
//
// Wraps the app and, based on dashboard `app_config`, can replace the whole UI
// with a blocking screen:
//   - maintenance_mode === true  -> "We'll be back soon" using maintenance_message
//   - installed version < min_app_version -> force-update prompt
//
// Fail-safe: while config is still loading, or if it failed to load, children
// render normally. We only ever block on a positive, successfully-read signal.

import { useMemo } from 'react';
import { View, Text, StyleSheet, Image, Pressable, Linking, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import appJson from '../app.json';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';
import { useAppConfig } from './AppConfig';

const INSTALLED_VERSION = appJson?.expo?.version || '0.0.0';

// Returns negative if a < b, positive if a > b, 0 if equal. Tolerates missing
// or malformed parts by treating them as 0.
function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const STORE_URL = Platform.select({
  ios: 'https://apps.apple.com/app/id000000000',
  android: 'market://details?id=com.unipurse.app',
  default: 'https://unipurse.app',
});

function BlockScreen({ icon, title, message, cta, onPress }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.center}>
        <View style={styles.logoTile}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logoMark}
            resizeMode="contain"
          />
        </View>

        <View style={styles.iconCircle}>
          <Feather name={icon} size={26} color={colors.greenD} />
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>

        {cta ? (
          <Pressable
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
            onPress={onPress}
          >
            <Text style={styles.buttonText}>{cta}</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.brandFoot}>UniPurse</Text>
    </SafeAreaView>
  );
}

export default function AppGate({ children }) {
  const { values, loaded, error } = useAppConfig();

  // Fail-safe: don't block before config is read, or if it failed.
  if (!loaded || error) return children;

  const maintenanceOn = values.maintenance_mode === true;
  if (maintenanceOn) {
    const message =
      (typeof values.maintenance_message === 'string' && values.maintenance_message.trim()) ||
      "We're carrying out scheduled maintenance. Please check back shortly.";
    return (
      <BlockScreen
        icon="tool"
        title="We'll be back soon"
        message={message}
      />
    );
  }

  const minVersion = values.min_app_version;
  if (minVersion && compareVersions(INSTALLED_VERSION, minVersion) < 0) {
    return (
      <BlockScreen
        icon="download"
        title="Update required"
        message={`A newer version of UniPurse is available. Please update to version ${minVersion} or later to continue.`}
        cta="Update now"
        onPress={() => Linking.openURL(STORE_URL).catch(() => {})}
      />
    );
  }

  return children;
}

const makeStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },

  logoTile: {
    width: 64, height: 64, borderRadius: 18,
    backgroundColor: colors.greenSub,
    borderWidth: colors.hairline, borderColor: colors.greenB,
    alignItems: 'center', justifyContent: 'center', marginBottom: 28,
  },
  logoMark: { width: 40, height: 40 },

  iconCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.borderS,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },

  title: {
    fontFamily: fonts.heading, fontSize: 24, color: colors.ink,
    textAlign: 'center', marginBottom: 10,
  },
  message: {
    fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.ink2,
    textAlign: 'center', lineHeight: 23,
  },

  button: {
    marginTop: 28, height: 52, borderRadius: 16, alignSelf: 'stretch',
    backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center',
  },
  // "Update now" sits on the bright green accent → use onGreen (not ink)
  buttonText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onGreen },

  brandFoot: {
    fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.ink3,
    textAlign: 'center', paddingBottom: 16,
  },
});
