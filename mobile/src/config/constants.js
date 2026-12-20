export const STORAGE_KEYS = {
  API_URL: '@lims/api_url',
  TOKEN: '@lims/token',
  USER: '@lims/user',
};

export const ROLES = ['Admin', 'Manager', 'Technician'];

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

// config/constants.js
export const DEFAULT_API_URL = 'https://kgupl-154-192-66-26.run.pinggy-free.link';
