import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Menu,
  X,
  Wrench,
  LogOut,
  CheckCheck,
  Shield,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { formatRelativeTime } from '../lib/api.js';

export default function Navbar() {
  const {
    user,
    organisation,
    notifications,
    unreadCount,
    isBuyer,
    isSupplier,
    isAdmin,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('msp_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('msp_theme', theme);
    } catch {
      // Keep the selected theme for this session when storage is unavailable.
    }
  }, [theme]);

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));

  const navItems = [
    { to: '/search', label: 'Search Parts', show: true },
    { to: '/buyer', label: 'Buyer Hub', show: Boolean(user && isBuyer) },
    { to: '/requests', label: 'Requests', show: Boolean(user) },
    { to: '/supplier', label: 'Supplier Hub', show: Boolean(user && isSupplier) },
    { to: '/inventory', label: 'Inventory', show: Boolean(user && isSupplier) },
    { to: '/enquiries', label: 'Enquiries', show: Boolean(user) },
    { to: '/profile', label: 'Business Profile', show: Boolean(user) },
    { to: '/admin', label: 'Admin Console', show: Boolean(user && isAdmin) },
    { to: '/contact', label: 'Contact Us', show: true },
  ].filter((item) => item.show);

  const isCurrent = (to) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(`${to}/`));

  const handleNotifClick = async (n) => {
    if (!n.readAt) await markNotificationRead(n.id);
    setNotifOpen(false);
    if (n.referenceType === 'Enquiry' && n.referenceId) navigate(`/enquiries/${n.referenceId}`);
    else if (n.referenceType === 'Listing' && n.referenceId) navigate(`/parts/${n.referenceId}`);
    else if (n.referenceType === 'Request' && n.referenceId) navigate(`/requests/${n.referenceId}`);
    else if (n.referenceType === 'Organisation' || n.referenceType === 'Report') navigate('/admin');
  };

  return (
    <header className="sticky top-0 z-40 border border-slate-800 bg-[#0f2942] text-white shadow-sm">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            to={user ? (isAdmin ? '/admin' : isBuyer ? '/buyer' : '/supplier') : '/'}
            className="flex items-center gap-2.5 rounded-md py-1 pr-2 font-bold tracking-tight text-white hover:text-amber-300"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-sm sm:text-base">The Missing Spare Part</span>
              <span className="hidden text-[11px] font-normal text-slate-300 sm:block">
                Hyperlocal Industrial Procurement
              </span>
            </span>
          </Link>
        </div>

        {/* Single primary nav landmark */}
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const active = isCurrent(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'border-b-2 border-amber-400 bg-white/15 font-semibold text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={theme === 'dark'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            <span className="theme-toggle__icons" aria-hidden="true">
              <Sun size={15} />
              <Moon size={14} />
              <i className={theme === 'dark' ? 'theme-toggle__thumb theme-toggle__thumb--dark' : 'theme-toggle__thumb'} />
            </span>
          </button>
          {user ? (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-expanded={notifOpen}
                  aria-controls="notifications-panel"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="tabular-nums absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-bold text-slate-950">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    id="notifications-panel"
                    className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl sm:w-96"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                      <span className="text-sm font-bold">Notifications</span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                          >
                            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          aria-label="Close notifications"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <li className="px-4 py-6 text-center text-sm text-slate-500">
                          No notifications yet.
                        </li>
                      ) : (
                        notifications.slice(0, 15).map((n) => (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => handleNotifClick(n)}
                              className={`w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                                !n.readAt ? 'bg-amber-50/70' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900">{n.title}</span>
                                <span className="shrink-0 text-[11px] text-slate-500">
                                  {formatRelativeTime(n.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{n.body}</p>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div className="hidden items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 sm:flex">
                <div className="text-right leading-tight">
                  <div className="flex items-center gap-1 text-xs font-semibold">
                    {isAdmin && <Shield className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />}
                    <span>{user.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-300">{organisation?.displayName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  aria-label="Sign out"
                  title="Sign out"
                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-white/15 hover:text-white"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-md border border-white/25 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-md bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-amber-400"
              >
                Register Business
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            aria-label="Toggle navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile"
          className="border-t border-white/15 bg-[#0b2035] px-4 py-3 lg:hidden"
        >
          <ul className="space-y-1">
            {navItems.map((item) => {
              const active = isCurrent(item.to);
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-md px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'border-l-4 border-amber-400 bg-white/15 font-semibold text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {user && (
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                    navigate('/');
                  }}
                  className="flex w-full items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm font-semibold text-amber-300"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out ({user.name})
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
