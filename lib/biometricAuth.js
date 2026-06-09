// lib/biometricAuth.js
//
// Biometric UNLOCK for LOGIN ONLY. This is a convenience layer on top of the
// existing PIN: when enabled, the user's PIN is stored in hardware-backed
// secure storage behind a biometric gate, and on the app-unlock screen we
// retrieve it and submit it through the SAME verify_pin path the keypad uses.
//
// It is NEVER used to approve money/PIN-gated actions — those keep the typed
// PIN + verify_pin exactly as before. The PIN always remains the fallback.
//
// Storage model:
//   - SecureStore item (PIN_KEY): the 4-digit PIN, written with
//     requireAuthentication:true so reading it triggers the OS biometric
//     prompt and the key is tied to the device's CURRENT enrolled biometrics.
//     If a fingerprint/face is later added or changed, the key is invalidated
//     and reads throw — we treat that as "enrollment changed" and self-heal.
//   - AsyncStorage flag (ENABLED_FLAG): a fast, non-prompting boolean so UI can
//     cheaply tell whether biometric login is on without triggering a prompt.

import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PIN_KEY = 'unipurse_biometric_pin';
const ENABLED_FLAG = 'unipurse_biometric_enabled';

// Options used for BOTH set and get so the keychain/keystore entry matches.
const SECURE_OPTS = {
  requireAuthentication: true,
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Hardware + enrollment capability. Never throws.
 * @returns {{hasHardware:boolean, isEnrolled:boolean, types:number[], available:boolean}}
 */
export async function getBiometricCapability() {
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { hasHardware, isEnrolled, types: types || [], available: hasHardware && isEnrolled };
  } catch {
    return { hasHardware: false, isEnrolled: false, types: [], available: false };
  }
}

/** Human label for the available biometric, e.g. "Face ID" / "Fingerprint". */
export function biometricLabel(types = []) {
  const FACE = LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION;
  const FINGER = LocalAuthentication.AuthenticationType.FINGERPRINT;
  if (types.includes(FACE)) return Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
  if (types.includes(FINGER)) return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
  return 'Biometrics';
}

/** Fast check (no biometric prompt) of whether the user turned the feature on. */
export async function isBiometricLoginEnabled() {
  try {
    return (await AsyncStorage.getItem(ENABLED_FLAG)) === '1';
  } catch {
    return false;
  }
}

/**
 * Explicit biometric prompt via expo-local-authentication. Used at ENROLLMENT
 * time to confirm presence before we store the PIN. (Retrieval uses SecureStore's
 * own gated read so we don't double-prompt.)
 * @returns {{success:boolean, error?:string}}
 */
export async function promptBiometric(promptMessage) {
  try {
    return await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN instead',
      disableDeviceFallback: true, // biometrics only — not the device passcode
    });
  } catch (e) {
    return { success: false, error: e?.message || 'unknown' };
  }
}

/**
 * Enroll: store the PIN behind the biometric gate and flip the enabled flag.
 * Caller MUST have already (a) confirmed a biometric prompt and (b) verified
 * the PIN against verify_pin before calling this.
 */
export async function enableBiometricLogin(pin) {
  await SecureStore.setItemAsync(PIN_KEY, String(pin), {
    ...SECURE_OPTS,
    authenticationPrompt: 'Confirm to enable biometric login',
  });
  await AsyncStorage.setItem(ENABLED_FLAG, '1');
}

/** Disable: delete the stored PIN and clear the flag. Safe to call anytime. */
export async function disableBiometricLogin() {
  // Try with and without options — deletion shouldn't prompt, but be thorough.
  try { await SecureStore.deleteItemAsync(PIN_KEY, SECURE_OPTS); } catch {}
  try { await SecureStore.deleteItemAsync(PIN_KEY); } catch {}
  try { await AsyncStorage.removeItem(ENABLED_FLAG); } catch {}
}

/**
 * Clear biometric login if it was on, and report whether it had been enabled
 * (so callers can prompt the user to re-enable). Used wherever the PIN changes.
 * @returns {boolean} true if biometric login was previously enabled
 */
export async function clearBiometricLogin() {
  const wasEnabled = await isBiometricLoginEnabled();
  await disableBiometricLogin();
  return wasEnabled;
}

/**
 * Retrieve the stored PIN behind a biometric prompt (the prompt IS this read).
 * @returns {{pin:string} | {error:'not_found'|'cancelled'|'invalidated'|'failed', raw?:string}}
 */
export async function unlockStoredPin(promptMessage) {
  // If biometrics were removed entirely on the device, the gated read can't
  // succeed and the entry is effectively dead — surface that as invalidated.
  const cap = await getBiometricCapability();
  if (!cap.available) return { error: 'invalidated' };

  try {
    const pin = await SecureStore.getItemAsync(PIN_KEY, {
      ...SECURE_OPTS,
      authenticationPrompt: promptMessage || 'Log in to UniPurse',
    });
    if (!pin) return { error: 'not_found' };
    return { pin };
  } catch (e) {
    const raw = (e?.message || '').toString();
    const lower = raw.toLowerCase();
    // Keystore/keychain says the key is gone because enrollment changed.
    const invalidated = /invalidat|permanently|biometric.*chang|key.*not.*found|decrypt/.test(lower);
    // User dismissed the OS prompt.
    const cancelled = /cancel|user_?fallback|user name|dismiss|-128/.test(lower);
    return { error: invalidated ? 'invalidated' : cancelled ? 'cancelled' : 'failed', raw };
  }
}
