import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { CURRENCY_RATES as DEFAULT_RATES } from '../services/data';
import { supabase } from '../lib/supabase';

export type Currency = 'CHF' | 'USD' | 'GBP' | 'EUR' | 'AED' | 'JPY';

export interface CartItem {
  id: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  strap: string;
  size: string;
  collection: string;
}

export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  image: string;
  collection: string;
}

export interface User {
  id: string | null;
  name: string;
  email: string;
  role: 'customer' | 'admin' | null;
  isLoggedIn: boolean;
}

const EMPTY_USER: User = { id: null, name: '', email: '', role: null, isLoggedIn: false };

export interface Notification {
  id: string;
  message: string;
  link: string;
  read: boolean;
}

interface GlobalState {
  cart: CartItem[];
  wishlist: WishlistItem[];
  user: User;
  authLoading: boolean;
  notifications: Notification[];
  currency: Currency;
  currencyRates: Record<string, number>;
  searchQuery: string;
  addToCart: (item: Omit<CartItem, 'quantity'>) => void;
  removeFromCart: (id: string, strap: string, size: string) => void;
  updateCartQuantity: (id: string, strap: string, size: string, quantity: number) => void;
  clearCart: () => void;
  addToWishlist: (item: WishlistItem) => void;
  removeFromWishlist: (id: string) => void;
  logout: () => Promise<void>;
  setCurrency: (c: Currency) => void;
  setSearchQuery: (q: string) => void;
  markNotificationRead: (id: string) => void;
}

const GlobalStateContext = createContext<GlobalState | undefined>(undefined);

export const GlobalStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('verde_cart') || '[]');
    } catch { return []; }
  });

  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('verde_wishlist') || '[]');
    } catch { return []; }
  });

  const [user, setUser] = useState<User>(EMPTY_USER);
  const [authLoading, setAuthLoading] = useState(true);

  // Load the profile row (name, role) for a given auth user id
  const loadProfile = useCallback(async (authUser: { id: string; email?: string | null }) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('name, role')
      .eq('id', authUser.id)
      .single();

    setUser({
      id: authUser.id,
      name: profile?.name || authUser.email?.split('@')[0] || '',
      email: authUser.email || '',
      role: (profile?.role as 'customer' | 'admin') || 'customer',
      isLoggedIn: true,
    });
  }, []);

  useEffect(() => {
    // Check for an existing session on load
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadProfile(session.user);
      } else {
        setUser(EMPTY_USER);
      }
      setAuthLoading(false);
    });

    // React to sign-in / sign-out / token refresh anywhere in the app
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(session.user);
      } else {
        setUser(EMPTY_USER);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [loadProfile]);

  const [currency, setCurrency] = useState<Currency>('CHF');
  const [currencyRates, setCurrencyRates] = useState<Record<string, number>>(DEFAULT_RATES);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([
    { id: '1', message: 'The Forêt Noir Limited Edition allocation window is now open.', link: '/limited-editions', read: false },
    { id: '2', message: 'Your Bespoke Consultation is ready to be scheduled.', link: '/bespoke', read: false },
    { id: '3', message: 'Welcome to the Circle of Excellence.', link: '/about', read: true },
    { id: '4', message: 'Explore our latest summer collections.', link: '/collections', read: true }
  ]);

  useEffect(() => {
    const exchangeRateUrl = import.meta.env.VITE_EXCHANGE_RATE_API_URL || 'https://api.exchangerate-api.com/v4/latest/CHF';
    fetch(exchangeRateUrl)
      .then(res => res.json())
      .then(data => {
        if (data && data.rates) {
          setCurrencyRates({
            CHF: 1,
            USD: data.rates.USD || DEFAULT_RATES.USD,
            GBP: data.rates.GBP || DEFAULT_RATES.GBP,
            EUR: data.rates.EUR || DEFAULT_RATES.EUR,
            AED: data.rates.AED || DEFAULT_RATES.AED,
            JPY: data.rates.JPY || DEFAULT_RATES.JPY,
          });
        }
      })
      .catch(() => {
        console.warn('Failed to fetch exchange rates, using defaults.');
      });
  }, []);

  const addToCart = useCallback((item: Omit<CartItem, 'quantity'>) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id && i.strap === item.strap && i.size === item.size);
      const updated = existing
        ? prev.map(i => i === existing ? { ...i, quantity: i.quantity + 1 } : i)
        : [...prev, { ...item, quantity: 1 }];
      localStorage.setItem('verde_cart', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const removeFromCart = useCallback((id: string, strap: string, size: string) => {
    setCart(prev => {
      const updated = prev.filter(i => !(i.id === id && i.strap === strap && i.size === size));
      localStorage.setItem('verde_cart', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const updateCartQuantity = useCallback((id: string, strap: string, size: string, quantity: number) => {
    if (quantity < 1) return;
    setCart(prev => {
      const updated = prev.map(i => (i.id === id && i.strap === strap && i.size === size) ? { ...i, quantity } : i);
      localStorage.setItem('verde_cart', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    localStorage.removeItem('verde_cart');
  }, []);

  const addToWishlist = useCallback((item: WishlistItem) => {
    setWishlist(prev => {
      if (prev.some(i => i.id === item.id)) return prev;
      const updated = [...prev, item];
      localStorage.setItem('verde_wishlist', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const removeFromWishlist = useCallback((id: string) => {
    setWishlist(prev => {
      const updated = prev.filter(i => i.id !== id);
      localStorage.setItem('verde_wishlist', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(EMPTY_USER);
    // Cart/wishlist are still device-local for now (Phase 3 moves these to Supabase too)
    localStorage.removeItem('verde_cart');
    localStorage.removeItem('verde_wishlist');
    setCart([]);
    setWishlist([]);
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  return (
    <GlobalStateContext.Provider value={{
      cart, wishlist, user, authLoading, notifications, currency, currencyRates, searchQuery,
      addToCart, removeFromCart, updateCartQuantity, clearCart,
      addToWishlist, removeFromWishlist, logout,
      setCurrency, setSearchQuery, markNotificationRead
    }}>
      {children}
    </GlobalStateContext.Provider>
  );
};

export const useGlobalState = () => {
  const context = useContext(GlobalStateContext);
  if (!context) throw new Error('useGlobalState must be used within GlobalStateProvider');
  return context;
};