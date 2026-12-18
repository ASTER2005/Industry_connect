import React from 'react';
import { BrowserRouter, HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import LandingPage from './pages/LandingPage.jsx';
import { LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages.jsx';
import SearchPage from './pages/SearchPage.jsx';
import PartDetailPage from './pages/PartDetailPage.jsx';
import BuyerDashboard from './pages/BuyerDashboard.jsx';
import SupplierDashboard from './pages/SupplierDashboard.jsx';
import { CreateRequestPage, RequestDetailPage, RequestsListPage } from './pages/RequestsPage.jsx';
import { EnquiriesListPage, EnquiryDetailPage } from './pages/EnquiriesPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminConsolePage from './pages/AdminConsolePage.jsx';
import ContactUsPage from './pages/ContactUsPage.jsx';

function ProtectedRoute({ children, requireAdmin = false }) {
  const { user, loading, isAdmin } = useAuth();
  if (loading) {
    return <div className="p-12 text-center text-sm text-slate-500">Loading session...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (requireAdmin && !isAdmin) return <Navigate to="/search" replace />;
  return children;
}

function AppShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/parts/:id" element={<PartDetailPage />} />
          <Route path="/contact" element={<ContactUsPage />} />

          <Route
            path="/buyer"
            element={
              <ProtectedRoute>
                <BuyerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/supplier"
            element={
              <ProtectedRoute>
                <SupplierDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests"
            element={
              <ProtectedRoute>
                <RequestsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests/new"
            element={
              <ProtectedRoute>
                <CreateRequestPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests/:id"
            element={
              <ProtectedRoute>
                <RequestDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/enquiries"
            element={
              <ProtectedRoute>
                <EnquiriesListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/enquiries/:id"
            element={
              <ProtectedRoute>
                <EnquiryDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProtectedRoute>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <AdminConsolePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-4 px-4">
          <span>
            The Missing Spare Part · Hyperlocal Industrial Spare-Parts Discovery &amp; Procurement MVP · Listings &amp;
            matches do not constitute engineering approval or authenticity certification.
          </span>
          <Link to="/contact" className="font-semibold text-blue-700 hover:underline">
            Contact Platform Support
          </Link>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const Router = import.meta.env.MODE === 'live' ? HashRouter : BrowserRouter;
  return (
    <Router>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </Router>
  );
}
