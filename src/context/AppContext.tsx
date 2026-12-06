import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AppNotification, CartItem, User } from '../types';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  route: string;
  navigate: (path: string) => void;
  user: User | null;
  token: string | null;
  loginSession: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => void;
  updateCartQuantity: (itemType: 'test' | 'package', itemId: number, delta: number) => void;
  removeFromCart: (itemType: 'test' | 'package', itemId: number) => void;
  clearCart: () => void;
  isInCart: (itemType: 'test' | 'package', itemId: number) => boolean;
  cartSubtotal: number;
  cartMrpTotal: number;
  cartSavings: number;
  notifications: AppNotification[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const ASSET_PATHS = {
  heroLab: '/src/assets/images/hero_diagnostics_lab_1796013248267.jpg',
  heroBanner: '/src/assets/images/hero_patient_care_banner_1796299810627.jpg',
  aboutLab: '/src/assets/images/about_lab_facility_1796127127350.jpg',
  homeCollection: '/src/assets/images/home_sample_collection_1796013248541.jpg',
  bloodVials: '/src/assets/images/blood_test_vials_1796013249800.jpg',
  wellnessPackage: '/src/assets/images/health_package_wellness_1796013249312.jpg',
  specialist: '/src/assets/images/lab_accreditation_specialist_1796013249716.jpg',
  authBackdrop: '/src/assets/images/auth_hospital_backdrop_1796216139381.jpg',
  adminBackdrop: '/src/assets/images/admin_lab_backdrop_1796216139623.jpg',
  testsBackdrop: '/src/assets/images/tests_catalog_backdrop_1796216140608.jpg',
  packagesBackdrop: '/src/assets/images/packages_wellness_backdrop_1796216141195.jpg',
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname || '/');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    const [basePath, hash] = path.split('#');
    const targetPath = basePath || '/';
    if (targetPath !== window.location.pathname || hash) {
      window.history.pushState({}, '', path);
      setRoute(targetPath);
    }
    setCartOpen(false);
    if (hash) {
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: AppNotification[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // ignore transient errors
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      void refreshNotifications();
    } else {
      setNotifications([]);
    }
  }, [token, refreshNotifications]);

  const loginSession = useCallback((newToken: string, newUser: User) => {
    setAuthToken(newToken);
    setToken(newToken);
    setUser((prevUser) => {
      if (prevUser && prevUser.id !== newUser.id) {
        setCart([]);
      }
      return newUser;
    });
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setCart([]);
    setNotifications([]);
    showToast('Signed out securely.', 'info');
    navigate('/');
  }, [navigate, showToast]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const res = await apiRequest<{ user: User }>('/api/auth/me');
    setUser(res.user);
  }, [token]);

  const addToCart = useCallback(
    (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.itemType === item.itemType && c.itemId === item.itemId);
        if (existing) {
          showToast(`${item.name} quantity updated in cart.`, 'info');
          return prev.map((c) =>
            c.itemType === item.itemType && c.itemId === item.itemId
              ? { ...c, quantity: Math.min(10, c.quantity + (item.quantity || 1)) }
              : c
          );
        }
        showToast(`Added ${item.name} to cart.`, 'success');
        return [...prev, { ...item, quantity: item.quantity || 1 }];
      });
    },
    [showToast]
  );

  const updateCartQuantity = useCallback((itemType: 'test' | 'package', itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.itemType === itemType && c.itemId === itemId
            ? { ...c, quantity: Math.max(0, Math.min(10, c.quantity + delta)) }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const removeFromCart = useCallback((itemType: 'test' | 'package', itemId: number) => {
    setCart((prev) => prev.filter((c) => !(c.itemType === itemType && c.itemId === itemId)));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const isInCart = useCallback(
    (itemType: 'test' | 'package', itemId: number) =>
      cart.some((c) => c.itemType === itemType && c.itemId === itemId),
    [cart]
  );

  const markNotificationRead = useCallback(async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  }, []);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((acc, item) => acc + item.price * item.quantity, 0), [cart]);
  const cartMrpTotal = useMemo(() => cart.reduce((acc, item) => acc + item.mrp * item.quantity, 0), [cart]);
  const cartSavings = Math.max(0, cartMrpTotal - cartSubtotal);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.is_read).length, [notifications]);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        token,
        loginSession,
        logout,
        refreshUser,
        cart,
        cartCount,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        isInCart,
        cartSubtotal,
        cartMrpTotal,
        cartSavings,
        notifications,
        unreadCount,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        showToast,
      }}
    >
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.tone === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : t.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-[#263238] border-slate-700 text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
