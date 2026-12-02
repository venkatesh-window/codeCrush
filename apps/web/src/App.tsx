import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Skeleton } from '@codecrush/ui';
import { AppShell } from '@/components/layout/AppShell';
import { AdminRoute, GuestOnlyRoute, ProtectedRoute } from '@/features/auth/components/RouteGuards';
import { useSessionRestore } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useSettingsStore } from '@/features/settings/store/settingsStore';
import { LandingPage } from '@/pages/LandingPage';
import { SignInPage } from '@/pages/SignInPage';
import { SignUpPage } from '@/pages/SignUpPage';

const GameMapPage = React.lazy(() =>
  import('@/pages/GameMapPage').then((m) => ({ default: m.GameMapPage })),
);
const ProfilePage = React.lazy(() =>
  import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const EditProfilePage = React.lazy(() =>
  import('@/pages/EditProfilePage').then((m) => ({ default: m.EditProfilePage })),
);
const SettingsPage = React.lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const RewardsPage = React.lazy(() =>
  import('@/pages/RewardsPage').then((m) => ({ default: m.RewardsPage })),
);
const AchievementsPage = React.lazy(() =>
  import('@/pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const ActivityPage = React.lazy(() =>
  import('@/pages/ActivityPage').then((m) => ({ default: m.ActivityPage })),
);
const LeaderboardsPage = React.lazy(() =>
  import('@/pages/LeaderboardsPage').then((m) => ({ default: m.LeaderboardsPage })),
);
const FriendsPage = React.lazy(() =>
  import('@/pages/FriendsPage').then((m) => ({ default: m.FriendsPage })),
);
const PublicPlayerProfilePage = React.lazy(() =>
  import('@/pages/PublicPlayerProfilePage').then((m) => ({ default: m.PublicPlayerProfilePage })),
);
const NotificationsPage = React.lazy(() =>
  import('@/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const CompetitionsPage = React.lazy(() =>
  import('@/pages/CompetitionsPage').then((m) => ({ default: m.CompetitionsPage })),
);
const CompetitionDetailPage = React.lazy(() =>
  import('@/pages/CompetitionDetailPage').then((m) => ({ default: m.CompetitionDetailPage })),
);
const TournamentsPage = React.lazy(() =>
  import('@/pages/TournamentsPage').then((m) => ({ default: m.TournamentsPage })),
);
const TournamentDetailPage = React.lazy(() =>
  import('@/pages/TournamentDetailPage').then((m) => ({ default: m.TournamentDetailPage })),
);
const ForgotPasswordPage = React.lazy(() =>
  import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = React.lazy(() =>
  import('@/pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const VerifyEmailPage = React.lazy(() =>
  import('@/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const LegalPolicyPage = React.lazy(() =>
  import('@/pages/LegalPolicyPage').then((m) => ({ default: m.LegalPolicyPage })),
);

const AdminDashboardPage = React.lazy(() =>
  import('@/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminProblemsPage = React.lazy(() =>
  import('@/pages/admin/AdminProblemsPage').then((m) => ({ default: m.AdminProblemsPage })),
);
const AdminProblemImportPage = React.lazy(() =>
  import('@/pages/admin/AdminProblemImportPage').then((m) => ({
    default: m.AdminProblemImportPage,
  })),
);
const AdminLevelsPage = React.lazy(() =>
  import('@/pages/admin/AdminLevelsPage').then((m) => ({ default: m.AdminLevelsPage })),
);
const AdminLevelEditorPage = React.lazy(() =>
  import('@/pages/admin/AdminLevelEditorPage').then((m) => ({ default: m.AdminLevelEditorPage })),
);
const AdminTopicsPage = React.lazy(() =>
  import('@/pages/admin/AdminTopicsPage').then((m) => ({ default: m.AdminTopicsPage })),
);
const AdminAuditLogsPage = React.lazy(() =>
  import('@/pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage })),
);
const AdminCompletionsPage = React.lazy(() =>
  import('@/pages/admin/AdminCompletionsPage').then((m) => ({ default: m.AdminCompletionsPage })),
);
const AdminGamificationPage = React.lazy(() =>
  import('@/pages/admin/AdminGamificationPage').then((m) => ({ default: m.AdminGamificationPage })),
);
const AdminCompetitionsPage = React.lazy(() =>
  import('@/pages/admin/AdminCompetitionsPage').then((m) => ({ default: m.AdminCompetitionsPage })),
);
const AdminTournamentsPage = React.lazy(() =>
  import('@/pages/admin/AdminTournamentsPage').then((m) => ({ default: m.AdminTournamentsPage })),
);
const AdminSocialModerationPage = React.lazy(() =>
  import('@/pages/admin/AdminSocialModerationPage').then((m) => ({
    default: m.AdminSocialModerationPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6" aria-busy="true">
      <Skeleton className="h-10 w-64 rounded-[var(--radius-md)]" />
      <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function ThemeAndMotionSync() {
  const themeMode = useSettingsStore((state) => state.themeMode);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.style.colorScheme = themeMode;
  }, [themeMode]);

  React.useEffect(() => {
    document.documentElement.setAttribute('data-reduced-motion', String(reducedMotion));
  }, [reducedMotion]);

  return null;
}

function SessionBootstrap({ enabled = true }: { enabled?: boolean }) {
  useSessionRestore(enabled);
  return null;
}

export function AppRoutes() {
  const location = useLocation();
  const isLoggingOut = useAuthStore((state) => state.isLoggingOut);
  const finishLogout = useAuthStore((state) => state.finishLogout);

  React.useEffect(() => {
    if (isLoggingOut && location.pathname === '/') {
      finishLogout();
    }
  }, [isLoggingOut, location.pathname, finishLogout]);

  return (
    <AppShell>
      <ThemeAndMotionSync />
      <React.Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/demo" element={<GameMapPage mode="demo" />} />

          <Route
            path="/login"
            element={
              <GuestOnlyRoute>
                <SignInPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnlyRoute>
                <SignUpPage />
              </GuestOnlyRoute>
            }
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route path="/privacy" element={<LegalPolicyPage topic="privacy" />} />
          <Route path="/terms" element={<LegalPolicyPage topic="terms" />} />
          <Route path="/cookies" element={<LegalPolicyPage topic="cookies" />} />
          <Route path="/rules" element={<LegalPolicyPage topic="rules" />} />
          <Route path="/support" element={<LegalPolicyPage topic="support" />} />

          <Route
            path="/map"
            element={
              <ProtectedRoute>
                <GameMapPage mode="authenticated" />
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
            path="/profile/edit"
            element={
              <ProtectedRoute>
                <EditProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/rewards"
            element={
              <ProtectedRoute>
                <RewardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/achievements"
            element={
              <ProtectedRoute>
                <AchievementsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/activity"
            element={
              <ProtectedRoute>
                <ActivityPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/leaderboards"
            element={
              <ProtectedRoute>
                <LeaderboardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leaderboards/global"
            element={
              <ProtectedRoute>
                <LeaderboardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leaderboards/weekly"
            element={
              <ProtectedRoute>
                <LeaderboardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leaderboards/friends"
            element={
              <ProtectedRoute>
                <LeaderboardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/friends"
            element={
              <ProtectedRoute>
                <FriendsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/friends/requests"
            element={
              <ProtectedRoute>
                <FriendsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/friends/search"
            element={
              <ProtectedRoute>
                <FriendsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/players/:username"
            element={
              <ProtectedRoute>
                <PublicPlayerProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competitions"
            element={
              <ProtectedRoute>
                <CompetitionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competitions/:slug"
            element={
              <ProtectedRoute>
                <CompetitionDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competitions/:slug/leaderboard"
            element={
              <ProtectedRoute>
                <CompetitionDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competitions/:slug/results"
            element={
              <ProtectedRoute>
                <CompetitionDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tournaments"
            element={
              <ProtectedRoute>
                <TournamentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tournaments/:slug"
            element={
              <ProtectedRoute>
                <TournamentDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tournaments/:slug/rounds/:roundId"
            element={
              <ProtectedRoute>
                <TournamentDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <Navigate to="/admin/dashboard" replace />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <AdminRoute>
                <AdminDashboardPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/problems"
            element={
              <AdminRoute>
                <AdminProblemsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/problems/import"
            element={
              <AdminRoute>
                <AdminProblemImportPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/levels"
            element={
              <AdminRoute>
                <AdminLevelsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/levels/:levelId"
            element={
              <AdminRoute>
                <AdminLevelEditorPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/topics"
            element={
              <AdminRoute>
                <AdminTopicsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/audit-logs"
            element={
              <AdminRoute>
                <AdminAuditLogsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/completions"
            element={
              <AdminRoute>
                <AdminCompletionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/gamification"
            element={
              <AdminRoute>
                <AdminGamificationPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/gamification/achievements"
            element={
              <AdminRoute>
                <AdminGamificationPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/gamification/rewards"
            element={
              <AdminRoute>
                <AdminGamificationPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/competitions"
            element={
              <AdminRoute>
                <AdminCompetitionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/competitions/create"
            element={
              <AdminRoute>
                <AdminCompetitionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/competitions/:id"
            element={
              <AdminRoute>
                <AdminCompetitionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/competitions/:id/participants"
            element={
              <AdminRoute>
                <AdminCompetitionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/competitions/:id/standings"
            element={
              <AdminRoute>
                <AdminCompetitionsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/tournaments"
            element={
              <AdminRoute>
                <AdminTournamentsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/tournaments/:id"
            element={
              <AdminRoute>
                <AdminTournamentsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/social"
            element={
              <AdminRoute>
                <AdminSocialModerationPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/leaderboards"
            element={
              <AdminRoute>
                <AdminSocialModerationPage />
              </AdminRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </React.Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionBootstrap />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
