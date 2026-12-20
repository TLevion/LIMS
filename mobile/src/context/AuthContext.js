import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useRef } from 'react';
import { Alert } from 'react-native'; 
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createApiClient, registerExpiryHandler } from '../services/api'; 
import { DEFAULT_API_URL, STORAGE_KEYS } from '../config/constants';
import { getToken, saveToken, deleteToken } from '../services/tokenStorage';

const AuthContext = createContext(null);

// The token goes to the platform keystore (finding S7); only the non-secret profile stays in AsyncStorage.
async function persistSession(token, user) {
  await saveToken(token);
  await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
}

// One place that wipes the stored session (this list used to be copy-pasted in two handlers).
// STORAGE_KEYS.TOKEN and the bare 'token'/'user' keys are legacy plaintext locations from older builds.
async function clearStoredSession(cartKey) {
  await deleteToken();
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.TOKEN,
    STORAGE_KEYS.USER,
    'token',
    'user',
    'warehouse_custody_lock_cart',
    cartKey,
  ]);
}

export function AuthProvider({ children }) {
  const [apiUrl, setApiUrlState] = useState(DEFAULT_API_URL);
  const [token, setToken] = useState(null);
  const [user, setUserState] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [cart, setCartState] = useState([]);

  // 🛡️ BREAK INFINITE LOOPS: Keep track of user changes without breaking function references
  const userRef = useRef(null);

  const setUser = useCallback((userVal) => {
    userRef.current = userVal;
    setUserState(userVal);
  }, []);

  // 🔑 Stable helper to compute partition keys directly from an explicit value, not component scope
  const computeCartKey = useCallback((targetUser) => {
    if (!targetUser || !targetUser.email) return 'warehouse_custody_cart_anonymous';
    const cleanEmail = targetUser.email.replace(/[^a-zA-Z0-9]/g, '_');
    return `warehouse_custody_cart_${cleanEmail}`;
  }, []);

  // 🛒 STABLE UPDATER: Never changes reference, preventing screen rendering loops
  const setCart = useCallback((updateOrValue) => {
    setCartState((currentCart) => {
      const nextCart = typeof updateOrValue === 'function' ? updateOrValue(currentCart) : updateOrValue;
      
      // Pull clean data from stable ref container safely
      const targetKey = computeCartKey(userRef.current);
      AsyncStorage.setItem(targetKey, JSON.stringify(nextCart))
        .catch(err => console.error("Failed writing tool custody vectors to system registry:", err));
        
      return nextCart;
    });
  }, [computeCartKey]);
const handleGlobalApiError = useCallback(async () => {
    console.warn("Session expired or invalid. Initiating automatic security teardown clearance.");
    
    const fallbackKey = computeCartKey(userRef.current);
    setToken(null);
    setUser(null);
    setCartState([]); 
    
    try {
      await clearStoredSession(fallbackKey);
      
      Alert.alert(
        "Session Expired", 
        "Your authentication security token has timed out or is invalid. Please sign back in to renew your credentials."
      );
    } catch (storageErr) {
      console.error('Failed to flush authentication storage credentials:', storageErr);
    }
  }, [computeCartKey, setUser]);

  useEffect(() => {
    registerExpiryHandler(handleGlobalApiError);

    async function hydrate() {
  try {
    const [storedToken, storedUser] = await Promise.all([
      getToken(),
      AsyncStorage.getItem(STORAGE_KEYS.USER),
    ]);

    // Old builds kept the token in plaintext AsyncStorage; delete it. Those users sign in once more.
    await AsyncStorage.removeItem(STORAGE_KEYS.TOKEN);

    if (storedToken) setToken(storedToken);
    
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      
      const targetKey = computeCartKey(parsedUser);
      const storedCart = await AsyncStorage.getItem(targetKey);
      if (storedCart) setCartState(JSON.parse(storedCart));
    }
  } catch (err) {
    console.warn('Failed to hydrate auth state:', err);
  } finally {
    setIsReady(true);
  }
}

    hydrate();
  }, [handleGlobalApiError, computeCartKey, setUser]);

  const api = useMemo(() => createApiClient(apiUrl, token), [apiUrl, token]);

  const setApiUrl = useCallback(async (url) => {
    const trimmed = url.trim().replace(/\/$/, '');
    setApiUrlState(trimmed);
    await AsyncStorage.setItem(STORAGE_KEYS.API_URL, trimmed);
  }, []);

  const applyAuthResult = useCallback(async (result) => {
    setToken(result.token);
    setUser(result.user);
    await persistSession(result.token, result.user);

    const targetKey = computeCartKey(result.user);
    const userCart = await AsyncStorage.getItem(targetKey);
    setCartState(userCart ? JSON.parse(userCart) : []);

    return result;
  }, [computeCartKey, setUser]);

  const login = useCallback(
    async (email, password, role) => {
      const client = createApiClient(apiUrl, null);
      const result = await client.login(email, password, role);
      return applyAuthResult(result);
    },
    [apiUrl, applyAuthResult],
  );

const logout = useCallback(async () => {
    const fallbackKey = computeCartKey(userRef.current);
    setToken(null);
    setUser(null);
    setCartState([]); 
    
    try {
      await clearStoredSession(fallbackKey);
    } catch (err) {
      console.error('Error during standard logout routine:', err);
    }
  }, [computeCartKey, setUser]);


  const value = useMemo(
    () => ({
      apiUrl,
      token,
      user,
      isReady,
      isAuthenticated: Boolean(token),
      api,
      cart,       
      setCart,    
      setApiUrl,
      login,
      logout,
    }),
    [apiUrl, token, user, isReady, api, cart, setCart, setApiUrl, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}