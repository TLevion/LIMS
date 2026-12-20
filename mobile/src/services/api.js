import AsyncStorage from '@react-native-async-storage/async-storage';

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

// 🌟 MUTABLE EXPIRY CALLBACK HOLDER
let onSessionExpiryCallback = null;

export function registerExpiryHandler(callback) {
  onSessionExpiryCallback = callback;
}

async function parseResponse(response) {
  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!response.ok) {
    // Standardizing backend error messaging structure mappings
    const message = data?.error || data?.message || `Request failed (${response.status})`;
    
    // 🌟 CENTRALIZED AUTO-LOGOUT INTERCEPTOR
    if (response.status === 401 && (
      message.toLowerCase().includes('expired') || 
      message.toLowerCase().includes('authenticated required') || 
      message.toLowerCase().includes('malformed') || 
      message.toLowerCase().includes('token')
    )) {
      console.warn("Detected expired or corrupted authentication session. Delegating cleanup to context handler...");
      
      if (typeof onSessionExpiryCallback === 'function') {
        onSessionExpiryCallback();
      }
    }

    throw new ApiError(message, response.status, data);
  }

  return data;
}

export function createApiClient(baseUrl, token) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Pinggy-No-Warning': 'true', // 🔥 Disables tunnel warning splash screens
  };

  if (token) {
    const cleanToken = token.startsWith('"') && token.endsWith('"') ? token.slice(1, -1) : token;
    headers.Authorization = `Bearer ${cleanToken.trim()}`;
  }

  async function request(path, options = {}) {
    const url = `${baseUrl.replace(/\/$/, '')}${path}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    });

    return parseResponse(response);
  }

  return {
    checkHealth: () => request('/health'),

    login: (email, password, role) =>
      request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, role }),
      }),

    // 🛡️ ADMINISTRATIVE USER CREATION PORTAL ENDPOINT
    provisionUser: (payload) =>
      request('/api/auth/provision-user', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    devLogin: (email, role) =>
      request('/api/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      }),

    // ==========================================
    // 📦 ITEM / ASSET MANAGEMENT METHODS
    // ==========================================
    createItem: (payload) =>
      request('/api/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getItemByPartNumber: (partNumber) =>
      request(`/api/items/${encodeURIComponent(partNumber)}`),

    // 🌟 FIXED: ADDED PURGE ENDPOINT TO RESOLVE UNDEFINED METHOD CRASH
    deleteItem: (id) =>
      request(`/api/items/${id}`, {
        method: 'DELETE',
      }),

    // ==========================================
    // 🌐 STORAGE GRID IMPLEMENTATION METHODS
    // ==========================================
    getLocationTree: () => 
      request('/api/items/locations/tree'),

    createLocation: (payload) =>
      request('/api/items/locations', { 
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getLocationsManifest: () => 
      request('/api/items/locations/manifest'),

    getDashboardReport: () =>
      request('/api/items/metrics/dashboard'),

    deleteLocation: (id) =>
      request(`/api/items/locations/${id}`, {
        method: 'DELETE',
      }),

    getLocationByUrn: (queryStr) =>
      request(`/api/items/search?query=${encodeURIComponent(queryStr)}`),

    searchItems: (queryStr) =>
      request(`/api/items/search?query=${encodeURIComponent(queryStr)}`),

    // ==========================================
    // 📦 STOCK MOVEMENT LOGGING
    // ==========================================
    logStockMovement: (payload) =>
      request('/api/items/movement', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    // ==========================================
    // 🛒 MATERIAL CART CHECKOUT LEDGER
    // ==========================================
    checkoutCart: (cartItems) =>
      request('/api/items/cart/checkout', {
        method: 'POST',
        body: JSON.stringify({ cartItems }),
      }),

    // ==========================================
    // 🔒 CUSTODY MANAGEMENT
    // ==========================================
    getUserCustody: () =>
      request('/api/items/custody', {
        method: 'GET'
      }),

    // ==========================================
    // 🧾 ORDER HISTORY LEDGER
    // ==========================================
    getOrders: () => request('/api/orders'),
    createOrder: (payload) =>
      request('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };
}

export { ApiError };