import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { KeycloakProvider } from './auth/KeycloakContext';
import ProtectedRoute from './auth/ProtectedRoute';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage';

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main>{children}</main>
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <KeycloakProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <PublicLayout>
                <LandingPage />
              </PublicLayout>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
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
  );
}
