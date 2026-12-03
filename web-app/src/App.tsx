import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KeycloakProvider } from './auth/KeycloakContext';
import ProtectedRoute from './auth/ProtectedRoute';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AppShell from './components/layout/AppShell';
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
    <>
      <Navbar />
      <main>{children}</main>
      <Footer />
    </>
  );
}

function AppPage({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <ProtectedRoute>
      <AppShell title={title}>
        {children}
      </AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <KeycloakProvider>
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
            <Route
              path="/dashboard"
              element={
                <AppPage title="Dashboard">
                  <DashboardPage />
                </AppPage>
              }
            />

            <Route
              path="/units"
              element={
                <AppPage title="Cold Units">
                  <UnitsPage />
                </AppPage>
              }
            />

            <Route
              path="/units/:id"
              element={
                <AppPage title="Unit Detail">
                  <UnitDetailPage />
                </AppPage>
              }
            />

            <Route
              path="/alerts"
              element={
                <AppPage title="Alerts">
                  <AlertsPage />
                </AppPage>
              }
            />

            <Route
              path="/excursions"
              element={
                <AppPage title="Excursions">
                  <ExcursionsPage />
                </AppPage>
              }
            />

            <Route
              path="/quality"
              element={
                <AppPage title="Quality Control">
                  <QualityPage />
                </AppPage>
              }
            />

            <Route
              path="/profile"
              element={
                <AppPage title="Profile">
                  <ProfilePage />
                </AppPage>
              }
            />

            {/* 404 */}
            <Route
              path="*"
              element={
                <PublicLayout>
                  <div className="min-h-screen flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-6xl font-black text-slate-700 mb-4">404</div>
                      <p className="text-slate-500 mb-6">Page not found</p>
                      <a href="/" className="btn-primary">Go home</a>
                    </div>
                  </div>
                </PublicLayout>
              }
            />
          </Routes>
        </BrowserRouter>
      </KeycloakProvider>
    </QueryClientProvider>
  );
}
