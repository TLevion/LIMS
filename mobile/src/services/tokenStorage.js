import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SECURE_KEYS } from '../config/constants';

/**
 * The JWT lives in the platform keystore (iOS Keychain / Android Keystore) instead of plain
 * AsyncStorage (finding S7). The web build has no keystore, so there the token is held in
 * memory only: it never touches localStorage and the user signs in again after a page reload.
 */
let webMemoryToken = null;
const isWeb = Platform.OS === 'web';

export async function getToken() {
  return isWeb ? webMemoryToken : SecureStore.getItemAsync(SECURE_KEYS.TOKEN);
}

export async function saveToken(token) {
  if (isWeb) { webMemoryToken = token; return; }
  await SecureStore.setItemAsync(SECURE_KEYS.TOKEN, token);
}

export async function deleteToken() {
  webMemoryToken = null;
  if (!isWeb) await SecureStore.deleteItemAsync(SECURE_KEYS.TOKEN);
}
