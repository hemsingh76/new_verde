import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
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
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);

  const [user, setUser] = useState<User>(EMPTY_USER);
  const [authLoading, setAuthLoading] = useState(true);

  // Pull the user's cart from Supabase, joined with watches for display data
  const fetchCart = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('cart_items')
      .select('watch_id, strap, size, quantity, watches ( name, price, images, collection )')
      .eq('user_id', userId);

    if (error) { console.error('Failed to load cart', error); return; }

    setCart((data || []).map((row: any) => ({
      id: row.watch_id,
      name: row.watches?.name || '',
      price: row.watches?.price || 0,
      image: row.watches?.images?.[0] || '',
      collection: row.watches?.collection || '',
      quantity: row.quantity,
      strap: row.strap,
      size: row.size,
    })));
  }, []);

  // Pull the user's wishlist from Supabase, joined with watches for display data
  const fetchWishlist = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('wishlist_items')
      .select('watch_id, watches ( name, price, images, collection )')
      .eq('user_id', userId);

    if (error) { console.error('Failed to load wishlist', error); return; }

    setWishlist((data || []).map((row: any) => ({
      id: row.watch_id,
      name: row.watches?.name || '',
      price: row.watches?.price || 0,
      image: row.watches?.images?.[0] || '',
      collection: row.watches?.collection || '',
    })));
  }, []);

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

    fetchCart(authUser.id);
    fetchWishlist(authUser.id);
  }, [fetchCart, fetchWishlist]);

  useEffect(() => {
    // Check for an existing session on load
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadProfile(session.user);
      } else {
        setUser(EMPTY_USER);
        setCart([]);
        setWishlist([]);
      }
      setAuthLoading(false);
    });

    // React to sign-in / sign-out / token refresh anywhere in the app
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(session.user);
      } else {
        setUser(EMPTY_USER);
        setCart([]);
        setWishlist([]);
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
    if (!user.id) return;
    const userId = user.id;

    setCart(prev => {
      const existing = prev.find(i => i.id === item.id && i.strap === item.strap && i.size === item.size);
      const updated = existing
        ? prev.map(i => i === existing ? { ...i, quantity: i.quantity + 1 } : i)
        : [...prev, { ...item, quantity: 1 }];

      const newQuantity = existing ? existing.quantity + 1 : 1;
      supabase
        .from('cart_items')
        .upsert(
          { user_id: userId, watch_id: item.id, strap: item.strap, size: item.size, quantity: newQuantity },
          { onConflict: 'user_id,watch_id,strap,size' }
        )
        .then(({ error }) => {
          if (error) { console.error('Failed to sync cart', error); toast.error('Could not save cart item.'); fetchCart(userId); }
        });

      return updated;
    });
  }, [user.id, fetchCart]);

  const removeFromCart = useCallback((id: string, strap: string, size: string) => {
    if (!user.id) return;
    const userId = user.id;

    setCart(prev => prev.filter(i => !(i.id === id && i.strap === strap && i.size === size)));

    supabase
      .from('cart_items')
      .delete()
      .match({ user_id: userId, watch_id: id, strap, size })
      .then(({ error }) => {
        if (error) { console.error('Failed to remove cart item', error); toast.error('Could not remove cart item.'); fetchCart(userId); }
      });
  }, [user.id, fetchCart]);

  const updateCartQuantity = useCallback((id: string, strap: string, size: string, quantity: number) => {
    if (quantity < 1 || !user.id) return;
    const userId = user.id;

    setCart(prev => prev.map(i => (i.id === id && i.strap === strap && i.size === size) ? { ...i, quantity } : i));

    supabase
      .from('cart_items')
      .update({ quantity })
      .match({ user_id: userId, watch_id: id, strap, size })
      .then(({ error }) => {
        if (error) { console.error('Failed to update cart quantity', error); toast.error('Could not update quantity.'); fetchCart(userId); }
      });
  }, [user.id, fetchCart]);

  const clearCart = useCallback(() => {
    if (!user.id) return;
    const userId = user.id;

    setCart([]);
    supabase.from('cart_items').delete().eq('user_id', userId).then(({ error }) => {
      if (error) console.error('Failed to clear cart', error);
    });
  }, [user.id]);

  const addToWishlist = useCallback((item: WishlistItem) => {
    if (!user.id) return;
    const userId = user.id;

    setWishlist(prev => {
      if (prev.some(i => i.id === item.id)) return prev;
      return [...prev, item];
    });

    supabase
      .from('wishlist_items')
      .upsert({ user_id: userId, watch_id: item.id }, { onConflict: 'user_id,watch_id' })
      .then(({ error }) => {
        if (error) { console.error('Failed to sync wishlist', error); toast.error('Could not save wishlist item.'); fetchWishlist(userId); }
      });
  }, [user.id, fetchWishlist]);

  const removeFromWishlist = useCallback((id: string) => {
    if (!user.id) return;
    const userId = user.id;

    setWishlist(prev => prev.filter(i => i.id !== id));

    supabase
      .from('wishlist_items')
      .delete()
      .match({ user_id: userId, watch_id: id })
      .then(({ error }) => {
        if (error) { console.error('Failed to remove wishlist item', error); toast.error('Could not remove wishlist item.'); fetchWishlist(userId); }
      });
  }, [user.id, fetchWishlist]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(EMPTY_USER);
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