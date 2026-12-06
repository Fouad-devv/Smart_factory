import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KeycloakProvider } from './auth/KeycloakContext';
import ProtectedRoute from './auth/ProtectedRoute';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AppShell from './components/layout/AppShell';
import { ThemeProvider } from './context/ThemeContext';
import { AppToaster } from './components/ui/Toast';
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage';
import UnitDetailPage from './pages/UnitDetailPage';
import AlertsPage from './pages/AlertsPage';
import ExcursionsPage from './pages/ExcursionsPage';
import ProfilePage from './pages/ProfilePage';
import UnitsPage from './pages/UnitsPage';
import AdminPage from './pages/AdminPage';
import AuditPage from './pages/AuditPage';
import { LayoutDashboard, Home, AlertTriangle } from 'lucide-react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

function AppPage({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="relative mx-auto mb-8 w-32 h-32">
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-blue-500/20 to-indigo-500/20 dark:from-blue-600/20 dark:to-indigo-600/20 blur-2xl" />
          <div className="relative w-32 h-32 rounded-3xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center border border-slate-200 dark:border-white/10">
            <AlertTriangle className="w-14 h-14 text-slate-300 dark:text-slate-600" />
          </div>
        </div>
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-widest mb-3">
          404 — Page not found
        </p>
        <h1 className="text-3xl font-black text-slate-900 dark:text-white mb-4">
          Somewhere off the cold chain
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mb-8 leading-relaxed">
          The page you're looking for doesn't exist or was moved.
          Head back to safety below.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/dashboard"
            className="btn-primary text-sm px-6 py-2.5"
          >
            <LayoutDashboard className="w-4 h-4" />
            Go to Dashboard
          </Link>
          <Link
            to="/"
            className="btn-secondary text-sm px-6 py-2.5"
          >
            <Home className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <KeycloakProvider>
          <AppToaster />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              {/* Public */}
              <Route
                path="/"
                element={
                  <PublicLayout>
                    <LandingPage />
                  </PublicLayout>
                }
              />

              {/* Protected app routes */}
              <Route path="/dashboard" element={<AppPage><DashboardPage /></AppPage>} />
              <Route path="/units" element={<AppPage><UnitsPage /></AppPage>} />
              <Route path="/units/:id" element={<AppPage><UnitDetailPage /></AppPage>} />
              <Route path="/alerts" element={<AppPage><AlertsPage /></AppPage>} />
              <Route path="/excursions" element={<AppPage><ExcursionsPage /></AppPage>} />
              <Route path="/profile" element={<AppPage><ProfilePage /></AppPage>} />
              <Route path="/admin" element={<AppPage><AdminPage /></AppPage>} />
              <Route path="/audit" element={<AppPage><AuditPage /></AppPage>} />

              {/* Quality removed — redirect to dashboard */}
              <Route path="/quality" element={<Navigate to="/dashboard" replace />} />
              <Route path="/quality/*" element={<Navigate to="/dashboard" replace />} />

              {/* 404 */}
              <Route
                path="*"
                element={
                  <PublicLayout>
                    <NotFoundPage />
                  </PublicLayout>
                }
              />
            </Routes>
          </BrowserRouter>
        </KeycloakProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
