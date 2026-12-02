import * as React from 'react';
import { Link, useLocation } from 'react-router';
import {
  Award,
  Bell,
  Calendar,
  ChevronDown,
  Coins,
  Compass,
  Flag,
  Flame,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
  UserPlus,
  Users,
  X,
  Zap,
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

  const [moreMenuOpen, setMoreMenuOpen] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const moreMenuRef = React.useRef<HTMLDivElement>(null);

  const apiOnline = healthQuery.data?.status === 'ok';
  const apiReachable = Boolean(healthQuery.data);
  const isAdmin = isAuthenticated && authUser?.role === UserRole.ADMIN;

  React.useEffect(() => {
    setMoreMenuOpen(false);
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    if (!moreMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  const primaryNavItems = React.useMemo(() => {
    if (isAuthenticated) {
      return [
        { to: '/map', label: 'World Map', icon: MapIcon, matchPrefix: '/map' },
        {
          to: '/competitions',
          label: 'Contests',
          icon: Flag,
          matchPrefixes: ['/competitions', '/tournaments'],
        },
        { to: '/leaderboards', label: 'Leaderboards', icon: Trophy, matchPrefix: '/leaderboards' },
        { to: '/friends', label: 'Friends', icon: Users, matchPrefix: '/friends' },
      ];
    }
    return [
      { to: '/', label: 'Home', icon: Home, exact: true },
      { to: '/demo', label: 'Demo Map', icon: Sparkles, matchPrefix: '/demo' },
    ];
  }, [isAuthenticated]);

  const secondaryNavItems = React.useMemo(() => {
    if (!isAuthenticated) return [];
    return [
      {
        to: '/activity',
        label: 'Activity & Streak',
        description: 'Daily calendar and streak milestones',
        icon: Calendar,
      },
      {
        to: '/achievements',
        label: 'Achievements',
        description: 'Unlocked badges and reward XP',
        icon: Award,
      },
      {
        to: '/rewards',
        label: 'Rewards & Ledger',
        description: 'XP history and rank progression',
        icon: Coins,
      },
      {
        to: '/settings',
        label: 'Settings',
        description: 'Theme, map direction, and accounts',
        icon: Settings,
      },
    ];
  }, [isAuthenticated]);

  const mobileBottomItems = React.useMemo(() => {
    if (!isAuthenticated) {
      return [
        { to: '/', label: 'Home', icon: Home },
        { to: '/demo', label: 'Demo', icon: Sparkles },
        { to: '/login', label: 'Sign In', icon: LogIn },
        { to: '/register', label: 'Sign Up', icon: UserPlus },
      ];
    }
    return [
      { to: '/map', label: 'Map', icon: MapIcon },
      { to: '/leaderboards', label: 'Ranks', icon: Trophy },
      { to: '/competitions', label: 'Contests', icon: Flag },
      { to: '/friends', label: 'Friends', icon: Users },
      { to: '/profile', label: 'Profile', icon: UserIcon },
    ];
  }, [isAuthenticated]);

  const isRouteActive = React.useCallback(
    (item: {
      to: string;
      exact?: boolean;
      matchPrefix?: string;
      matchPrefixes?: readonly string[];
    }) => {
      if (item.exact) return location.pathname === item.to;
      if (item.matchPrefixes) {
        return item.matchPrefixes.some((prefix) => location.pathname.startsWith(prefix));
      }
      return location.pathname.startsWith(item.matchPrefix ?? item.to);
    },
    [location.pathname],
  );

  const secondaryActive = secondaryNavItems.some((item) => location.pathname.startsWith(item.to));
  const activeUser = isDemoRoute ? demoUser : authUser;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-page)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-md)] focus:bg-[var(--action-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="group flex shrink-0 items-center gap-2.5 rounded-[var(--radius-md)] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--action-primary-depth)] border-b-[3px] bg-[var(--action-primary)] text-white shadow-xs transition-transform group-hover:-translate-y-0.5">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                CodeCrush
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {primaryNavItems.map((item) => {
                const active = isRouteActive(item);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                      active
                        ? 'bg-[var(--action-primary-tint)] font-semibold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {isAuthenticated ? (
                <div className="relative" ref={moreMenuRef}>
                  <button
                    type="button"
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setMoreMenuOpen((prev) => !prev)}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                      secondaryActive || moreMenuOpen
                        ? 'bg-[var(--action-primary-tint)] font-semibold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span>Progress</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform',
                        moreMenuOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {moreMenuOpen ? (
                    <div
                      role="menu"
                      aria-label="Progress and account links"
                      className="absolute left-0 top-full z-50 mt-2 w-64 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-[var(--shadow-float)]"
                    >
                      {secondaryNavItems.map((entry) => {
                        const EntryIcon = entry.icon;
                        const active = location.pathname.startsWith(entry.to);
                        return (
                          <Link
                            key={entry.to}
                            to={entry.to}
                            role="menuitem"
                            onClick={() => setMoreMenuOpen(false)}
                            className={cn(
                              'flex items-start gap-3 rounded-[var(--radius-md)] px-3 py-2.5 transition-colors',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                              active
                                ? 'bg-[var(--action-primary-tint)] text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                                : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]',
                            )}
                          >
                            <EntryIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold leading-tight">{entry.label}</p>
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                {entry.description}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {isAdmin ? (
                <Link
                  to="/admin/dashboard"
                  aria-current={location.pathname.startsWith('/admin') ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                    location.pathname.startsWith('/admin')
                      ? 'bg-[var(--action-accent-tint)] font-semibold text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Admin</span>
                </Link>
              ) : null}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isDemoRoute ? (
              <Badge variant="accent" className="hidden sm:inline-flex">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Demo Sandbox</span>
              </Badge>
            ) : null}

            {activeUser ? (
              <Link
                to={isDemoRoute ? '/demo' : '/rewards'}
                className="hidden items-center gap-2.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
                title="View XP ledger and streak status"
              >
                <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                  <Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
                  <span>{activeUser.streakDays ?? 0}d</span>
                </span>
                <span className="h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeUser.totalXP} XP</span>
                </span>
              </Link>
            ) : null}

            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} theme`}
              title={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} mode`}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] px-2.5 sm:px-3',
                'bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer',
                'hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
              )}
            >
              {themeMode === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>

            {isAuthenticated && authUser ? (
              <>
                <Link
                  to="/notifications"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  title="Notifications"
                  className={cn(
                    'relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)]',
                    'bg-[var(--surface-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  )}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--action-accent)] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : null}
                </Link>

                <Link
                  to="/profile"
                  aria-label={`Open profile for ${authUser.username}`}
                  className="flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5 pr-2.5 transition-colors hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <AvatarEmblem
                    avatarId={authUser.avatar}
                    avatarUrl={authUser.avatarUrl}
                    alt={`${authUser.username} avatar`}
                    size="sm"
                  />
                  <span className="hidden text-xs font-semibold text-[var(--text-primary)] sm:inline tabular-nums">
                    Lv. {authUser.currentLevel}
                  </span>
                </Link>

                <Button
                  size="sm"
                  variant="ghost"
                  isLoading={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden min-h-9 px-2.5 sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden xl:inline">Sign Out</span>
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

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
              aria-expanded={mobileDrawerOpen}
              aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {mobileDrawerOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileDrawerOpen ? (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 lg:hidden">
            <nav
              aria-label="Secondary navigation"
              className="mx-auto grid max-w-7xl gap-1 sm:grid-cols-2"
            >
              {primaryNavItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'flex items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-[var(--action-primary-tint)] font-semibold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {secondaryNavItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'flex items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-[var(--action-primary-tint)] font-semibold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {isAdmin ? (
                <Link
                  to="/admin/dashboard"
                  className="flex items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Admin Panel</span>
                </Link>
              ) : null}

              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => logoutMutation.mutate()}
                  className="flex items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-left text-sm font-medium text-[var(--action-destructive)] hover:bg-[var(--action-destructive-tint)] cursor-pointer sm:hidden"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <div className="flex gap-2 pt-2 sm:hidden">
                  <Link to="/login" className="flex-1">
                    <Button size="sm" variant="secondary" className="w-full">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" className="flex-1">
                    <Button size="sm" variant="primary" className="w-full">
                      Sign Up
                    </Button>
                  </Link>
                </div>
              )}
            </nav>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="flex-1 pb-20 md:pb-10">
        {children}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/80 py-6 text-xs text-[var(--text-muted)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <span
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-0.5 font-medium text-[var(--text-secondary)]"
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
                  'h-1.5 w-1.5 rounded-full',
                  apiOnline ? 'bg-emerald-500' : apiReachable ? 'bg-amber-500' : 'bg-slate-400',
                )}
                aria-hidden="true"
              />
              <span>{apiOnline ? 'System Online' : apiReachable ? 'DB Offline' : 'Offline'}</span>
            </span>
            <p>
              CodeCrush is an independent programming adventure platform and is not affiliated with
              LeetCode or Codeforces.
            </p>
          </div>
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
          mobileBottomItems.length >= 5 ? 'grid-cols-5' : 'grid-cols-4',
        )}
      >
        {mobileBottomItems.map((item) => {
          const active =
            item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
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
