import * as React from 'react';
import { Link, useLocation } from 'react-router';
import {
  Award,
  Bell,
  Calendar,
  Coins,
  Compass,
  Flag,
  Flame,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
  UserPlus,
  Users,
} from 'lucide-react';
import { UserRole } from '@codecrush/shared';
import { Badge, Button, cn } from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useBackendHealthQuery, useGameAdventureData } from '@/features/game/hooks/useGameData';
import { useSettingsStore } from '@/features/settings/store/settingsStore';
import { useNotificationsUnreadCountQuery } from '@/features/social/hooks/useSocial';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const isDemoRoute = location.pathname === '/demo';

  const authUser = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);
  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);

  const { user: demoUser } = useGameAdventureData();
  const themeMode = useSettingsStore((state) => state.themeMode);
  const toggleThemeMode = useSettingsStore((state) => state.toggleThemeMode);
  const healthQuery = useBackendHealthQuery();
  const logoutMutation = useLogoutMutation();
  const unreadQuery = useNotificationsUnreadCountQuery(isAuthenticated && !isDemoRoute);
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  const apiOnline = healthQuery.data?.status === 'ok';
  const apiReachable = Boolean(healthQuery.data);

  const isAdmin = isAuthenticated && authUser?.role === UserRole.ADMIN;

  const navItems = React.useMemo(() => {
    if (isAuthenticated) {
      const items = [
        { to: '/', label: 'Home', icon: Home },
        { to: '/map', label: 'World Map', icon: MapIcon },
        { to: '/leaderboards', label: 'Leaderboards', icon: Trophy },
        { to: '/competitions', label: 'Contests', icon: Flag },
        { to: '/friends', label: 'Friends', icon: Users },
        { to: '/activity', label: 'Activity', icon: Calendar },
        { to: '/achievements', label: 'Achievements', icon: Award },
        { to: '/rewards', label: 'Rewards', icon: Coins },
        { to: '/profile', label: 'Profile', icon: UserIcon },
        { to: '/settings', label: 'Settings', icon: Settings },
      ];
      if (isAdmin) {
        items.push({ to: '/admin/dashboard', label: 'Admin', icon: ShieldCheck });
      }
      return items;
    }
    return [
      { to: '/', label: 'Home', icon: Home },
      { to: '/demo', label: 'Demo Map', icon: Sparkles },
      { to: '/login', label: 'Sign In', icon: LogIn },
      { to: '/register', label: 'Sign Up', icon: UserPlus },
    ];
  }, [isAuthenticated, isAdmin]);

  const mobileNavItems = React.useMemo(() => {
    if (!isAuthenticated) return navItems;
    const priorityPaths = new Set([
      '/map',
      '/leaderboards',
      '/competitions',
      '/friends',
      '/profile',
    ]);
    return navItems.filter((item) => priorityPaths.has(item.to));
  }, [isAuthenticated, navItems]);

  const activeUser = isDemoRoute ? demoUser : authUser;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-page)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-md)] focus:bg-[var(--action-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="group flex items-center gap-2.5 rounded-[var(--radius-md)] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--action-primary-depth)] border-b-3 bg-[var(--action-primary)] text-white shadow-sm transition-transform group-hover:-translate-y-0.5">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                CodeCrush
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden flex-wrap items-center gap-0.5 lg:flex"
            >
              {navItems.map((item) => {
                const active =
                  item.to === '/admin/dashboard'
                    ? location.pathname.startsWith('/admin')
                    : item.to === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.to);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                      active
                        ? 'bg-[var(--action-primary-tint)] text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isDemoRoute ? (
              <Badge variant="accent" className="hidden sm:inline-flex">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Demo Sandbox</span>
              </Badge>
            ) : null}

            <div
              className="hidden items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] lg:inline-flex"
              title={
                apiOnline
                  ? 'Backend API and PostgreSQL are connected'
                  : apiReachable
                    ? 'Backend API reachable, database offline'
                    : 'Backend API unreachable'
              }
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  apiOnline ? 'bg-emerald-500' : apiReachable ? 'bg-amber-500' : 'bg-slate-400',
                )}
                aria-hidden="true"
              />
              <span>{apiOnline ? 'API Online' : apiReachable ? 'DB Offline' : 'Offline'}</span>
            </div>

            {activeUser ? (
              <div className="flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-bold tabular-nums">
                <Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
                <span>{activeUser.streakDays ?? 0}d</span>
                <span className="mx-1 text-[var(--border-strong)]" aria-hidden="true">
                  |
                </span>
                <span className="text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                  {activeUser.totalXP} XP
                </span>
              </div>
            ) : null}

            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} theme`}
              className={cn(
                'inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)]',
                'bg-[var(--surface-elevated)] text-[var(--text-secondary)] transition-colors cursor-pointer',
                'hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
              )}
            >
              {themeMode === 'light' ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {isAuthenticated && authUser ? (
              <>
                <Link
                  to="/notifications"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className={cn(
                    'relative inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)]',
                    'bg-[var(--surface-elevated)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  )}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--action-accent)] px-1 text-[10px] font-extrabold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : null}
                </Link>
                <Link
                  to="/profile"
                  aria-label={`Open profile for ${authUser.username}`}
                  className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1 pr-3 transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <AvatarEmblem
                    avatarId={authUser.avatar}
                    avatarUrl={authUser.avatarUrl}
                    alt={`${authUser.username} avatar`}
                    size="sm"
                  />
                  <span className="hidden text-xs font-bold text-[var(--text-primary)] sm:inline">
                    Lv. {authUser.currentLevel}
                  </span>
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  isLoading={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  aria-label="Sign out"
                  className="hidden sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </Button>
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login">
                  <Button size="sm" variant="secondary">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm" variant="primary">
                    Create Account
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 pb-20 md:pb-8">
        {children}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/70 py-5 text-xs text-[var(--text-muted)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <p>
            CodeCrush is an independent programming adventure platform and is not affiliated with
            LeetCode or Codeforces.
          </p>
          <div className="flex flex-wrap items-center gap-4 font-semibold">
            <Link to="/privacy" className="hover:text-[var(--text-primary)] hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-[var(--text-primary)] hover:underline">
              Terms
            </Link>
            <Link to="/cookies" className="hover:text-[var(--text-primary)] hover:underline">
              Cookies
            </Link>
            <Link to="/rules" className="hover:text-[var(--text-primary)] hover:underline">
              Contest Rules
            </Link>
            <Link to="/support" className="hover:text-[var(--text-primary)] hover:underline">
              Support
            </Link>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 grid border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/95 backdrop-blur-md md:hidden',
          mobileNavItems.length >= 5 ? 'grid-cols-5' : 'grid-cols-4',
        )}
      >
        {mobileNavItems.map((item) => {
          const active =
            item.to === '/admin/dashboard'
              ? location.pathname.startsWith('/admin')
              : location.pathname === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                active
                  ? 'text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
