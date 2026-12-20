import Constants from 'expo-constants';

export const STORAGE_KEYS = {
  API_URL: '@lims/api_url',
  /** Legacy plaintext token location (AsyncStorage). Only read to delete it; the token now lives in SecureStore. */
  TOKEN: '@lims/token',
  USER: '@lims/user',
};

/** SecureStore keys may only contain letters, digits, '.', '-' and '_'. */
export const SECURE_KEYS = {
  TOKEN: 'lims.token',
};

export const ROLES = ['Admin', 'Manager', 'Technician'];
export const MANAGEMENT_ROLES = ['Admin', 'Manager'];

/** True for roles allowed to create/delete inventory and locations (single definition, was repeated in 3 screens). */
export const canManageInventory = (user) => MANAGEMENT_ROLES.includes(user?.role);

export const ROLE_META = {
  Admin: {
    label: 'Admin',
    description: 'Full system access and user management',
    icon: 'shield-checkmark-outline',
    colorKey: 'admin',
  },
  Manager: {
    label: 'Manager',
    description: 'Add inventory and manage stock levels',
    icon: 'clipboard-outline',
    colorKey: 'manager',
  },
  Technician: {
    label: 'Technician',
    description: 'Look up items and view locations',
    icon: 'search-outline',
    colorKey: 'technician',
  },
};

/**
 * Backend address, taken from build-time configuration (finding S9: a public tunnel URL used to be hard-coded here).
 * Set EXPO_PUBLIC_API_URL in mobile/.env (see .env.example) or expo.extra.apiUrl in app.json.
 * Empty means "not configured"; the login screen then explains what to do.
 */
export const DEFAULT_API_URL = String(
  process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || '',
).trim().replace(/\/$/, '');

