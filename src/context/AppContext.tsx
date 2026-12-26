import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase } from '../lib/firebase';
import type { CartItem, Principal, Product, ProductExtra } from '../types';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  path: string;
  search: string;
  navigate: (to: string) => void;
  settings: Record<string, string>;
  refreshSettings: () => Promise<void>;
  // Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotalKurus: number;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, quantity: number, extras: ProductExtra[]) => void;
  updateCartQty: (key: string, delta: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  // QR table
  activeTable: number | null;
  setActiveTable: (num: number | null) => void;
  // Auth (tokens strictly kept in React memory, never localStorage)
  principal: Principal | null;
  authReady: boolean;
  authToken: string | null;
  setSession: (token: string, principal: Principal) => void;
  refreshProfile: (overrideToken?: string) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  // Toasts
  toast: ToastState | null;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const CART_STORAGE_KEY = 'coffee_gonya_cart_v1';
const SESSION_STORAGE_KEY = 'coffee_gonya_session_v1';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [search, setSearch] = useState<string>(() => window.location.search || '');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartItem[]>(readStoredCart);
  const [isCartOpen, setCartOpen] = useState(false);
  const [activeTable, setActiveTable] = useState<number | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const m = Number(params.get('masa'));
    return Number.isInteger(m) && m > 0 ? m : null;
  });

  // Session token is persisted in localStorage so page refreshes keep the user signed in
  const [authToken, setAuthToken] = useState<string | null>(() => readStoredToken());
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  const navigate = useCallback((to: string) => {
    const [nextPath, nextSearch] = to.split('?');
    const normalizedPath = nextPath || '/';
    const normalizedSearch = nextSearch ? `?${nextSearch}` : '';
    window.history.pushState({}, '', `${normalizedPath}${normalizedSearch}`);
    setPath(normalizedPath);
    setSearch(normalizedSearch);
    const params = new URLSearchParams(normalizedSearch);
    const masa = Number(params.get('masa'));
    if (Number.isInteger(masa) && masa > 0) {
      setActiveTable(masa);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setPath(window.location.pathname || '/');
      setSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings ?? {});
      }
    } catch (err) {
      console.error('Settings load error:', err);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  // Restore stored session on first load / page refresh
  useEffect(() => {
    let cancelled = false;
    const stored = readStoredToken();
    if (!stored) {
      setAuthReady(true);
      return;
    }

    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${stored}` },
        });
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setAuthToken(stored);
            setPrincipal(data.principal);
          }
        } else if (res.status === 401 || res.status === 403) {
          writeStoredToken(null);
          if (!cancelled) {
            setAuthToken(null);
            setPrincipal(null);
          }
        }
      } catch (err) {
        console.error('Session restore error:', err);
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const apiFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      let token = authToken;
      if (!token && auth.currentUser) {
        try {
          token = await auth.currentUser.getIdToken();
        } catch {
          token = null;
        }
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [authToken],
  );

  const refreshProfile = useCallback(
    async (overrideToken?: string) => {
      const tokenToUse = overrideToken ?? authToken;
      let resolvedToken = tokenToUse;
      if (!resolvedToken && auth.currentUser) {
        resolvedToken = await auth.currentUser.getIdToken();
      }
      if (!resolvedToken) {
        setPrincipal(null);
        return;
      }
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${resolvedToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPrincipal(data.principal);
      } else {
        if (!overrideToken) {
          setPrincipal(null);
          setAuthToken(null);
          writeStoredToken(null);
        }
      }
    },
    [authToken],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !readStoredToken()) {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = await res.json();
            setPrincipal(data.principal);
          }
        } catch (err) {
          console.error('Firebase sync error:', err);
        }
      }
    });
    return () => unsub();
  }, []);

  const setSession = useCallback((token: string, nextPrincipal: Principal) => {
    writeStoredToken(token);
    setAuthToken(token);
    setPrincipal(nextPrincipal);
  }, []);

  const logout = useCallback(async () => {
    writeStoredToken(null);
    setAuthToken(null);
    setPrincipal(null);
    try {
      if (auth.currentUser) {
        await logOutFirebase();
      }
    } catch {
      // ignore firebase signout errors
    }
    showToast('Çıkış yapıldı.', 'info');
    navigate('/');
  }, [navigate, showToast]);

  const addToCart = useCallback(
    (product: Product, quantity: number, extras: ProductExtra[]) => {
      if (!product.inStock) {
        showToast('Bu ürün şu anda stokta bulunmuyor.', 'error');
        return;
      }
      const sortedIds = extras.map((e) => e.id).sort((a, b) => a - b);
      const key = `${product.id}:${sortedIds.join(',')}`;
      setCart((prev) => {
        const idx = prev.findIndex((item) => item.key === key);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
          return updated;
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            name: product.name,
            imageUrl: product.imageUrl,
            unitPriceKurus: product.priceKurus,
            extras,
            quantity,
          },
        ];
      });
      showToast(`${product.name} sepete eklendi.`);
    },
    [showToast],
  );

  const updateCartQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((s, item) => s + item.quantity, 0), [cart]);
  const cartSubtotalKurus = useMemo(
    () =>
      cart.reduce((s, item) => {
        const exSum = item.extras.reduce((es, ex) => es + ex.priceKurus, 0);
        return s + (item.unitPriceKurus + exSum) * item.quantity;
      }, 0),
    [cart],
  );

  return (
    <AppContext.Provider
      value={{
        path,
        search,
        navigate,
        settings,
        refreshSettings,
        cart,
        cartCount,
        cartSubtotalKurus,
        isCartOpen,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        activeTable,
        setActiveTable,
        principal,
        authReady,
        authToken,
        setSession,
        refreshProfile,
        logout,
        apiFetch,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
