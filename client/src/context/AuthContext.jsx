import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, apiFetch, getStoredToken, setStoredToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organisation, setOrganisation] = useState(null);
  const [meta, setMeta] = useState({
    categories: [],
    categoryCriticalAttributes: {},
    conditions: [],
    units: [],
    priceBases: [],
    businessTypes: [],
    pinAreas: [],
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const announce = useCallback((message, tone = 'info') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshNotifications = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const data = await apiFetch('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore if logged out
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const [metaData] = await Promise.all([apiFetch('/meta')]);
      setMeta(metaData);

      const token = getStoredToken();
      if (!token) {
        setUser(null);
        setOrganisation(null);
        setLoading(false);
        return;
      }

      const me = await apiFetch('/auth/me');
      setUser(me.user);
      setOrganisation(me.organisation);
      setUnreadCount(me.unreadNotifications || 0);
      await refreshNotifications();
    } catch {
      setStoredToken(null);
      setUser(null);
      setOrganisation(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Real-time Socket.IO connection when supported; polling fallback on serverless deployments
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) return undefined;

    if (meta.realtimeSupported === false) {
      const timer = setInterval(() => {
        refreshNotifications();
      }, 20000);
      return () => clearInterval(timer);
    }

    const socket = io(API_BASE_URL || '/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
    });

    socket.on('notification:new', (ntf) => {
      setNotifications((prev) => [ntf, ...prev]);
      setUnreadCount((c) => c + 1);
      announce(ntf.title, ntf.type?.includes('urgent') ? 'warning' : 'info');
    });

    socket.on('enquiry:updated', () => {
      refreshNotifications();
    });

    return () => {
      socket.disconnect();
    };
  }, [user, meta.realtimeSupported, announce, refreshNotifications]);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredToken(data.token);
    setUser(data.user);
    setOrganisation(data.organisation);
    await refreshNotifications();
    announce(`Signed in as ${data.user.name} (${data.organisation.displayName})`, 'success');
    return data;
  }, [announce, refreshNotifications]);

  const register = useCallback(async (payload) => {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setStoredToken(data.token);
    setUser(data.user);
    setOrganisation(data.organisation);
    await refreshNotifications();
    announce(`Registered ${data.organisation.displayName}`, 'success');
    return data;
  }, [announce, refreshNotifications]);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setOrganisation(null);
    setNotifications([]);
    setUnreadCount(0);
    announce('Signed out', 'info');
  }, [announce]);

  const markNotificationRead = useCallback(async (id) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
    setUnreadCount(0);
  }, []);

  const roles = user?.roles || [];
  const isBuyer = roles.includes('buyer') || roles.includes('admin');
  const isSupplier = roles.some((r) => ['factory_supplier', 'dealer', 'repair_shop'].includes(r));
  const isAdmin = roles.includes('admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        organisation,
        meta,
        notifications,
        unreadCount,
        loading,
        isBuyer,
        isSupplier,
        isAdmin,
        toast,
        announce,
        login,
        register,
        logout,
        refreshSession,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
      {/* Centralized polite live region + non-intrusive status toast */}
      <div aria-live="polite" aria-atomic="true" className="fixed bottom-4 right-4 z-50 max-w-sm">
        {toast && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
              toast.tone === 'error'
                ? 'border-red-300 bg-red-50 text-red-900'
                : toast.tone === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : toast.tone === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-slate-300 bg-white text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs font-semibold underline opacity-75 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
