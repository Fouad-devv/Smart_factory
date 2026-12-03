import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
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
import QualityPage from './pages/QualityPage';
import ProfilePage from './pages/ProfilePage';
import UnitsPage from './pages/UnitsPage';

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
              <Route path="/quality" element={<AppPage><QualityPage /></AppPage>} />
              <Route path="/profile" element={<AppPage><ProfilePage /></AppPage>} />

              {/* 404 */}
              <Route
                path="*"
                element={
                  <PublicLayout>
                    <div className="min-h-[60vh] flex items-center justify-center">
                      <div className="text-center">
                        <div className="text-6xl font-black text-slate-300 dark:text-slate-700 mb-4">404</div>
                        <p className="text-slate-500 mb-6">Page not found</p>
                        <Link to="/" className="btn-primary">Go home</Link>
                      </div>
                    </div>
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
