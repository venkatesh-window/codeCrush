import * as React from 'react';
import { Link, useLocation } from 'react-router';
import {
  Award,
  CheckSquare,
  Database,
  FileUp,
  Flag,
  History,
  Layers,
  LayoutDashboard,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trophy,
} from 'lucide-react';
import { Badge, cn } from '@codecrush/ui';

const ADMIN_TABS = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/problems', label: 'Problem Catalog', icon: Database },
  { to: '/admin/problems/import', label: 'Bulk Import', icon: FileUp },
  { to: '/admin/levels', label: 'Level Builder', icon: Layers },
  { to: '/admin/topics', label: 'Topics', icon: Tag },
  { to: '/admin/completions', label: 'Submissions', icon: CheckSquare },
  { to: '/admin/gamification', label: 'Gamification', icon: Award },
  { to: '/admin/competitions', label: 'Competitions', icon: Flag },
  { to: '/admin/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/admin/social', label: 'Moderation', icon: ShieldAlert },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
];

interface AdminLayoutProps {
  title: string;
  description: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AdminLayout({ title, description, actions, children }: AdminLayoutProps) {
  const location = useLocation();

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <Badge variant="info">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Content Studio</span>
            </Badge>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {title}
            </h1>
            <p className="max-w-2xl text-sm text-[var(--text-secondary)]">{description}</p>
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
        </div>

        <nav
          aria-label="Admin navigation"
          className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-4"
        >
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isExact = location.pathname === tab.to;
            const isLevelDetail =
              tab.to === '/admin/levels' && location.pathname.startsWith('/admin/levels/');
            const isProblemSub =
              tab.to === '/admin/problems' && location.pathname === '/admin/problems';
            const isGamificationSub =
              tab.to === '/admin/gamification' &&
              location.pathname.startsWith('/admin/gamification');
            const active = isExact || isLevelDetail || isProblemSub || isGamificationSub;

            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] px-3.5 py-2 text-xs font-bold uppercase tracking-wide transition-colors sm:text-sm sm:normal-case sm:tracking-normal',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  active
                    ? 'bg-[var(--action-primary-tint)] text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
