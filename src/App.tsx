import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { HouseholdProvider } from './contexts/HouseholdContext';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { FamilyDashboardPage } from './pages/FamilyDashboardPage';
import { HistoryReportsPage } from './pages/HistoryReportsPage';
import { InvitePage } from './pages/InvitePage';
import { LoginPage } from './pages/LoginPage';
import { ManageHouseholdPage } from './pages/ManageHouseholdPage';
import { NoHouseholdPage } from './pages/NoHouseholdPage';
import { ProfilePage } from './pages/ProfilePage';
import { SystemAdminPage } from './pages/SystemAdminPage';
import { TodayPage } from './pages/TodayPage';

function AppRoutes() {
  const { authUser, profile, isSystemAdmin, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7FAFA] text-[#4E626E]">
        {t('common.loading')}
      </div>
    );
  }

  const hasHousehold = Boolean(profile?.householdId && profile.deletedAt == null);
  const isManager = profile?.role === 'home_manager';

  const defaultHome = !authUser
    ? '/login'
    : hasHousehold
      ? profile?.role === 'home_manager'
        ? '/dashboard'
        : '/today'
      : isSystemAdmin
        ? '/admin'
        : '/welcome';

  return (
    <Routes>
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route
        path="/login"
        element={authUser ? <Navigate to={defaultHome} replace /> : <LoginPage />}
      />

      {!authUser ? (
        <Route path="*" element={<Navigate to="/login" replace />} />
      ) : (
        <Route
          path="*"
          element={
            <AppShell>
              <Routes>
                <Route path="/welcome" element={<NoHouseholdPage />} />
                <Route
                  path="/today"
                  element={hasHousehold ? <TodayPage /> : <Navigate to={defaultHome} replace />}
                />
                <Route
                  path="/dashboard"
                  element={
                    hasHousehold ? (
                      <FamilyDashboardPage />
                    ) : (
                      <Navigate to={defaultHome} replace />
                    )
                  }
                />
                <Route
                  path="/history"
                  element={
                    hasHousehold ? <HistoryReportsPage /> : <Navigate to={defaultHome} replace />
                  }
                />
                <Route
                  path="/manage"
                  element={
                    hasHousehold && isManager ? (
                      <ManageHouseholdPage />
                    ) : (
                      <Navigate to={defaultHome} replace />
                    )
                  }
                />
                <Route
                  path="/admin"
                  element={
                    isSystemAdmin ? <SystemAdminPage /> : <Navigate to={defaultHome} replace />
                  }
                />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="*" element={<Navigate to={defaultHome} replace />} />
              </Routes>
            </AppShell>
          }
        />
      )}
    </Routes>
  );
}

function RootWithProviders() {
  const { authUser, profile } = useAuth();
  return (
    <I18nProvider authenticated={Boolean(authUser)} preferredLang={profile?.preferredLang}>
      <HouseholdProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </HouseholdProvider>
    </I18nProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <RootWithProviders />
    </AuthProvider>
  );
}

export default App;
