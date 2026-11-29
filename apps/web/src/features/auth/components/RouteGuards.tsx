import * as React from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ShieldAlert } from 'lucide-react';
import { UserRole } from '@codecrush/shared';
import { Button, Card, CardContent, Skeleton } from '@codecrush/ui';
import { useAuthStore } from '../store/authStore';

function AuthGateSkeleton() {
  return (
    <div
      className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6"
      aria-label="Restoring session"
      aria-busy="true"
    >
      <Skeleton className="h-24 w-full rounded-[var(--radius-xl)]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const isLoggingOut = useAuthStore((state) => state.isLoggingOut);
  const location = useLocation();

  if (status === 'idle' || status === 'loading' || isLoggingOut) {
    return <AuthGateSkeleton />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const isLoggingOut = useAuthStore((state) => state.isLoggingOut);
  const location = useLocation();

  if (status === 'idle' || status === 'loading' || isLoggingOut) {
    return <AuthGateSkeleton />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.role !== UserRole.ADMIN) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14">
        <Card>
          <CardContent className="space-y-4 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--action-destructive-tint)] text-[var(--action-destructive)]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
              Administrator Access Required
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Your account ({user.username}) has standard player privileges and cannot access the
              CodeCrush Admin Content Studio.
            </p>
            <div className="pt-2">
              <Link to="/map">
                <Button variant="primary">Back to World Map</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}

export function GuestOnlyRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);

  if (status === 'idle' || status === 'loading') {
    return <AuthGateSkeleton />;
  }

  if (status === 'authenticated') {
    return <Navigate to="/map" replace />;
  }

  return <>{children}</>;
}
